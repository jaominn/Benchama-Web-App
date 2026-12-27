import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  BADGE_META,
  findAccountByHandle,
  resolveAccountBadge,
  type AccountBadgeType,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import { ViewportPortal } from './ViewportPortal';

export const VERIFIED_BADGE_SCALLOP_PATH =
  'M39.44,10.59 A10.8,10.8 0 0,1 60.56,10.59 ' +
  'A10.8,10.8 0 0,1 78.85,21.15 ' +
  'A10.8,10.8 0 0,1 89.41,39.44 ' +
  'A10.8,10.8 0 0,1 89.41,60.56 ' +
  'A10.8,10.8 0 0,1 78.85,78.85 ' +
  'A10.8,10.8 0 0,1 60.56,89.41 ' +
  'A10.8,10.8 0 0,1 39.44,89.41 ' +
  'A10.8,10.8 0 0,1 21.15,78.85 ' +
  'A10.8,10.8 0 0,1 10.59,60.56 ' +
  'A10.8,10.8 0 0,1 10.59,39.44 ' +
  'A10.8,10.8 0 0,1 21.15,21.15 ' +
  'A10.8,10.8 0 0,1 39.44,10.59 Z';

export const VERIFIED_BADGE_DATA_URL =
  `data:image/svg+xml;utf8,` +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<path d="${VERIFIED_BADGE_SCALLOP_PATH}" fill="#f6c313"/>` +
      `<path d="M31.5 52.5 L44.5 65.5 L70 35" fill="none" stroke="#ffffff" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `</svg>`
  );

export function BadgeIconSvg({
  badge,
  className = 'w-4 h-4',
}: {
  badge: AccountBadgeType;
  className?: string;
}) {
  if (badge === 'admin') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
        <circle cx="50" cy="50" r="46" fill="#f97316" />
        <line
          x1="50"
          y1="25"
          x2="50"
          y2="75"
          stroke="#ffffff"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <line
          x1="28.35"
          y1="37.5"
          x2="71.65"
          y2="62.5"
          stroke="#ffffff"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <line
          x1="71.65"
          y1="37.5"
          x2="28.35"
          y2="62.5"
          stroke="#ffffff"
          strokeWidth="10"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (badge === 'test') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
        <circle cx="50" cy="50" r="46" fill="#f97316" />
        <path
          d="M27 36 L41 50 L27 64"
          fill="none"
          stroke="#ffffff"
          strokeWidth="9.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="49"
          y1="64"
          x2="73"
          y2="64"
          stroke="#ffffff"
          strokeWidth="9.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (badge === 'president') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
        <defs>
          <linearGradient id="bj-grad-president" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#facc15" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill="url(#bj-grad-president)" />
        <path
          d="M31.5 52.5 L44.5 65.5 L70 35"
          fill="none"
          stroke="#ffffff"
          strokeWidth="11.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (badge === 'council') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
        <circle cx="50" cy="50" r="46" fill="#222831" />
        <path
          d="M31.5 52.5 L44.5 65.5 L70 35"
          fill="none"
          stroke="#ffffff"
          strokeWidth="11.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const fillColor = badge === 'teacher' ? '#2563eb' : '#f6c313';
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path d={VERIFIED_BADGE_SCALLOP_PATH} fill={fillColor} />
      <path
        d="M31.5 52.5 L44.5 65.5 L70 35"
        fill="none"
        stroke="#ffffff"
        strokeWidth="11.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface VerifiedBadgeProps {
  account?: Pick<BenchamaAccount, 'handle' | 'profile'> | null;
  handle?: string;
  badgeType?: AccountBadgeType | 'none' | null;
  showBadge?: boolean;
  className?: string;
  showOfficialNoticeOnTap?: boolean;
}

export function VerifiedBadge({
  account,
  handle,
  badgeType,
  showBadge,
  className = 'w-[17px] h-[17px]',
  showOfficialNoticeOnTap = true,
}: VerifiedBadgeProps) {
  const [showNotice, setShowNotice] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeBelow: boolean }>({
    top: 0,
    left: 0,
    placeBelow: false,
  });
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!showNotice) return;
    const t = window.setTimeout(() => setShowNotice(false), 2400);
    return () => window.clearTimeout(t);
  }, [showNotice]);

  const resolvedTarget =
    account ?? (handle ? findAccountByHandle(handle) ?? handle : undefined);
  const resolved = resolveAccountBadge(resolvedTarget, badgeType, showBadge);
  if (!resolved) return null;

  const badgeLabel = BADGE_META[resolved].description;

  const handleClick = (e: MouseEvent) => {
    if (!showOfficialNoticeOnTap) return;
    e.preventDefault();
    e.stopPropagation();
    if (spanRef.current) {
      const rect = spanRef.current.getBoundingClientRect();
      const placeBelow = rect.top < 72;
      const centerX = rect.left + rect.width / 2;
      const halfSafe = Math.min(110, Math.max(60, window.innerWidth / 2 - 12));
      setCoords({
        top: placeBelow ? rect.bottom + 8 : rect.top - 8,
        left: Math.max(halfSafe, Math.min(window.innerWidth - halfSafe, centerX)),
        placeBelow,
      });
      setShowNotice(true);
    }
  };

  return (
    <span
      ref={spanRef}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          handleClick(e as unknown as MouseEvent);
        }
      }}
      title={badgeLabel}
      aria-label={badgeLabel}
      className={`inline-flex items-center justify-center align-middle cursor-pointer select-none active:scale-90 transition-transform ${className}`}
    >
      <BadgeIconSvg badge={resolved} className="w-full h-full block" />

      {showNotice && (
        <ViewportPortal>
          <div
            className="fixed inset-0 z-[200] pointer-events-auto"
            onClick={(e) => {
              e.stopPropagation();
              setShowNotice(false);
            }}
          >
            <div
              className="fixed z-[201] pointer-events-none"
              style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                transform: coords.placeBelow
                  ? 'translate3d(-50%, 0, 0)'
                  : 'translate3d(-50%, -100%, 0)',
              }}
            >
              <div
                className={`animate-benchama-modal ${
                  coords.placeBelow ? 'origin-top' : 'origin-bottom'
                } flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900/95 backdrop-blur-md text-white text-[12.5px] font-semibold shadow-[0_12px_28px_rgba(15,23,42,0.32)] ring-1 ring-white/15 whitespace-nowrap max-w-[calc(100vw-24px)]`}
              >
                <BadgeIconSvg badge={resolved} className="w-4 h-4 shrink-0" />
                <span>{badgeLabel}</span>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}
    </span>
  );
}
