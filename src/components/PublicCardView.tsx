import { useEffect, useState, type CSSProperties } from 'react';
import { AlertCircle, ArrowLeft, Cake, IdCard, Loader2 } from './AppIcons';
import {
  formatClassLabel,
  formatRoomSyncCode,
  formatThaiBirthday,
} from '../lib/benchamaAuth';
import {
  ATTENDANCE_META,
  formatThaiTime,
} from '../lib/benchamaData';
import {
  FOIL_PALETTES,
  decodeInlineCardPayload,
  fetchSharedCard,
  resolveShareBgMode,
  snapshotToAccount,
  type PublicCardSnapshot,
} from '../lib/benchamaShare';
import {
  resolveCardFoil,
  resolveCardStyle,
  resolveCardTexture,
} from '../lib/benchamaTheme';
import { StudentIdCard3D } from './StudentIdCard3D';

interface PublicCardViewProps {
  code: string | null;
  inlinePayload: string | null;
  isSignedIn: boolean;
  onExit: () => void;
}

export function PublicCardView({
  code,
  inlinePayload,
  isSignedIn,
  onExit,
}: PublicCardViewProps) {
  const [snapshot, setSnapshot] = useState<PublicCardSnapshot | null>(() =>
    inlinePayload ? decodeInlineCardPayload(inlinePayload) : null
  );
  const [loading, setLoading] = useState<boolean>(() => Boolean(code && !inlinePayload));
  const [notFound, setNotFound] = useState<boolean>(
    () => !code && (!inlinePayload || !decodeInlineCardPayload(inlinePayload))
  );

  useEffect(() => {
    if (!code) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    void fetchSharedCard(code).then((data) => {
      if (!active) return;
      if (data) {
        setSnapshot(data);
        setNotFound(false);
      } else if (inlinePayload) {
        const decoded = decodeInlineCardPayload(inlinePayload);
        setSnapshot(decoded);
        setNotFound(!decoded);
      } else {
        setNotFound(true);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [code, inlinePayload]);

  const foilId = resolveCardFoil(snapshot?.cardFoil);
  const palette = FOIL_PALETTES[foilId];
  const rawBgMode = resolveShareBgMode(snapshot?.shareBgMode);
  const customBgDataUrl =
    rawBgMode === 'custom' && snapshot?.shareBgDataUrl
      ? snapshot.shareBgDataUrl
      : null;
  const bgMode =
    rawBgMode === 'custom' && !customBgDataUrl ? 'gradient' : rawBgMode;
  const isDarkUi = bgMode === 'dark' || (bgMode === 'custom' && !!customBgDataUrl);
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
  const bgStyle = {
    '--share-c1': palette.bgStops[0],
    '--share-c2': palette.bgStops[1],
    '--share-c3': palette.bgStops[2],
    '--share-c4': palette.bgStops[3],
  } as CSSProperties;

  if (loading) {
    return (
      <main
        className="benchama-share-screen min-h-dvh w-full flex flex-col items-center justify-center px-5"
        style={{
          ...bgStyle,
          paddingTop: 'max(2.5rem, calc(env(safe-area-inset-top, 0px) + 1rem))',
          paddingBottom: 'max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
        }}
      >
        <div className="benchama-card px-7 py-6 flex items-center gap-3 text-[15px] font-medium text-[#2b3036]">
          <Loader2 className="w-5 h-5 animate-spin text-[var(--app-accent)]" />
          <span>กำลังโหลดการ์ด BenchamaID...</span>
        </div>
      </main>
    );
  }

  if (notFound || !snapshot) {
    return (
      <main
        className="benchama-backdrop min-h-dvh w-full flex flex-col items-center justify-center px-5"
        style={{
          paddingTop: 'max(2.5rem, calc(env(safe-area-inset-top, 0px) + 1rem))',
          paddingBottom: 'max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
        }}
      >
        <div className="benchama-card animate-benchama-card w-full max-w-[400px] p-7 text-center">
          <div className="w-12 h-12 rounded-full bg-[#fff1f2] text-[#b42318] flex items-center justify-center mx-auto mb-3.5">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-[20px] font-bold text-[#222831]">
            ไม่พบโปรไฟล์ที่แชร์นี้
          </h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[#5c6d80]">
            ลิงก์อาจหมดอายุหรือไม่ถูกต้อง กรุณาขอลิงก์ใหม่อีกครั้ง
          </p>
          <button
            type="button"
            onClick={onExit}
            className="benchama-primary-btn mt-5 h-[44px] px-7 text-[15px] font-semibold cursor-pointer"
          >
            {isSignedIn ? 'กลับสู่แอป' : 'เข้าสู่ระบบ BenchamaID'}
          </button>
        </div>
      </main>
    );
  }

  const { account, todayRecord } = snapshotToAccount(snapshot);
  const classroom = formatClassLabel(account.profile, account.handle);
  const syncCode = formatRoomSyncCode(account.profile, account.handle);
  const birthdayLabel = formatThaiBirthday(account.profile.birthday);

  return (
    <main
      className={`${containerBgClass} relative min-h-dvh w-full flex flex-col items-center justify-between px-5 sm:px-8 sm:py-10 overflow-x-hidden overscroll-y-contain touch-pan-y transition-colors duration-300`}
      style={{
        ...bgStyle,
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
        paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem))',
      }}
    >
      {(bgMode === 'gradient' || bgMode === 'pastel') && (
        <>
          <div aria-hidden="true" className="benchama-share-orb benchama-share-orb--a" />
          <div aria-hidden="true" className="benchama-share-orb benchama-share-orb--b" />
        </>
      )}
      {bgMode === 'gradient' && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-white/18" />
      )}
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

      <div className="relative z-10 w-full max-w-[440px] min-h-[56px] flex items-center justify-between">
        <button
          type="button"
          onClick={onExit}
          aria-label={isSignedIn ? 'กลับสู่แอป' : 'เข้าสู่ระบบ'}
          className={`h-[48px] px-4 rounded-full backdrop-blur-md shadow-[0_6px_18px_rgba(15,23,42,0.1)] inline-flex items-center gap-1.5 text-[14px] font-semibold transition-all active:scale-[0.96] cursor-pointer ${
            isDarkUi
              ? 'bg-white/20 hover:bg-white/30 text-white ring-1 ring-white/25'
              : 'bg-white/85 hover:bg-white text-[#222831]'
          }`}
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.4} />
          <span>{isSignedIn ? 'กลับสู่แอป' : 'เข้าสู่ระบบ'}</span>
        </button>

        <span
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 text-[15px] font-bold tracking-[-0.01em] ${
            isDarkUi ? 'text-white/90' : 'text-[#1f262e]/85'
          }`}
        >
          BenchamaID
        </span>

        <span className="w-[48px] shrink-0" aria-hidden="true" />
      </div>

      <div className="relative z-10 w-full max-w-[420px] min-w-0 my-auto py-8 animate-benchama-modal space-y-4">
        <StudentIdCard3D
          account={account}
          todayRecord={todayRecord}
          foilId={resolveCardFoil(snapshot.cardFoil)}
          textureId={resolveCardTexture(snapshot.cardTexture)}
          cardStyle={resolveCardStyle(snapshot.cardStyle)}
        />

        <section className="rounded-[28px] bg-white/92 backdrop-blur-md shadow-[0_14px_36px_rgba(15,23,42,0.12)] px-6 py-5 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[20px] font-bold text-[#222831] truncate">
                {snapshot.displayName}
              </h1>
              <p className="text-[14px] text-[#5f7690] truncate">
                @{snapshot.handle}
                {classroom ? ` · ${classroom}` : ''}
              </p>
            </div>
            {syncCode && (
              <span className="text-[12.5px] font-bold text-[#475569] bg-[#eef2f6] px-2.5 py-1 rounded-full shrink-0 tabular-nums">
                {syncCode}
              </span>
            )}
          </div>

          {snapshot.bio && (
            <p className="text-[14.5px] leading-relaxed text-[#3d4d5e] break-words">
              {snapshot.bio}
            </p>
          )}

          {snapshot.showStudentIdOnCard && snapshot.studentId?.trim() && (
            <p className="inline-flex items-center gap-1.5 mr-3 text-[13px] font-semibold text-[#334155] tabular-nums">
              <IdCard className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
              <span>เลขบัตร {snapshot.studentId.trim()}</span>
            </p>
          )}

          {birthdayLabel && (
            <p className="inline-flex items-center gap-1.5 text-[13px] text-[#4e6073] tabular-nums">
              <Cake className="w-3.5 h-3.5 text-[var(--app-accent)] shrink-0" />
              <span>วันเกิด {birthdayLabel}</span>
            </p>
          )}

          {todayRecord && (
            <p className="text-[13px] text-[#5f7690]">
              สถานะวันนี้ ·{' '}
              <span className="font-semibold text-[#222831]">
                {ATTENDANCE_META[todayRecord.status].label}
              </span>
              {' · '}
              {formatThaiTime(todayRecord.updatedAt)} น.
            </p>
          )}
        </section>
      </div>

      <div className="relative z-10 h-2 shrink-0" />
    </main>
  );
}
