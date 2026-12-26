import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { isTestBadgeAccount, isVerifiedAccount } from '../lib/benchamaAuth';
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

export const TEST_CLOUD_TERMINAL_PATH =
  'M27,82 C13,82 5,72 5,59 C5,47 13,38 23,36 ' +
  'C22,22 33,10 47,10 C59,10 69,17 73,27 ' +
  'C77,25 82,25 86,28 C93,32 96,41 93,49 ' +
  'C97,55 97,65 92,72 C87,79 80,82 72,82 Z';

export const VERIFIED_BADGE_DATA_URL =
  `data:image/svg+xml;utf8,` +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
      `<path d="${VERIFIED_BADGE_SCALLOP_PATH}" fill="#f6c313"/>` +
      `<path d="M31.5 52.5 L44.5 65.5 L70 35" fill="none" stroke="#ffffff" stroke-width="11.5" stroke-linecap="round" stroke-linejoin="round"/>` +
      `</svg>`
  );

interface VerifiedBadgeProps {
  handle?: string;
  className?: string;
  showOfficialNoticeOnTap?: boolean;
}

export function VerifiedBadge({
  handle,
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

  const isTest = isTestBadgeAccount(handle);
  const isOfficial = isVerifiedAccount(handle);
  if (!isTest && !isOfficial) return null;

  const badgeLabel = isTest ? 'บัญชีทดสอบระบบ' : 'บัญชีนี้เป็นบัญชีทางการ';

  const handleClick = (e: MouseEvent) => {
    if (!showOfficialNoticeOnTap) return;
    e.preventDefault();
    e.stopPropagation();
    if (spanRef.current) {
      const rect = spanRef.current.getBoundingClientRect();
      const placeBelow = rect.top < 64;
      setCoords({
        top: placeBelow ? rect.bottom + 8 : rect.top - 8,
        left: Math.max(80, Math.min(window.innerWidth - 80, rect.left + rect.width / 2)),
        placeBelow,
      });
      setShowNotice(true);
    }
  };

  const renderSvg = (sizeClass: string) =>
    isTest ? (
      <svg viewBox="0 0 100 92" aria-hidden="true" className={sizeClass}>
        <path d={TEST_CLOUD_TERMINAL_PATH} fill="#2589f5" />
        <path
          d="M27 36 L39 50 L27 64"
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
    ) : (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={sizeClass}>
        <path d={VERIFIED_BADGE_SCALLOP_PATH} fill="#f6c313" />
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
      {renderSvg('w-full h-full block')}

      {showNotice && (
        <ViewportPortal>
          <div
            className="fixed inset-0 z-[120] pointer-events-auto"
            onClick={(e) => {
              e.stopPropagation();
              setShowNotice(false);
            }}
          >
            <div
              className="fixed z-[121] pointer-events-none animate-benchama-modal transition-all"
              style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                transform: coords.placeBelow
                  ? 'translate(-50%, 0)'
                  : 'translate(-50%, -100%)',
              }}
            >
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/95 backdrop-blur-md text-white text-[12px] font-semibold shadow-[0_12px_28px_rgba(15,23,42,0.35)] ring-1 ring-white/15 whitespace-nowrap">
                {renderSvg('w-3.5 h-3.5 shrink-0')}
                <span>{badgeLabel}</span>
              </div>
            </div>
          </div>
        </ViewportPortal>
      )}
    </span>
  );
}
