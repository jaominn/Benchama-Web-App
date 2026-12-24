import { useState } from 'react';
import { BENCHAMA_EMBLEM_URL } from '../lib/benchamaAuth';

interface BenchamaHeaderProps {
  size?: 'auth' | 'splash';
  align?: 'center' | 'responsive';
  compact?: boolean;
}

export function BenchamaEmblem({ className }: { className?: string }) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`flex items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-bold ${className ?? ''}`}
        aria-label="ตราโรงเรียนเบญจมราชูทิศ"
      >
        บ.ร.
      </div>
    );
  }

  return (
    <img
      src={BENCHAMA_EMBLEM_URL}
      alt="ตราโรงเรียนเบญจมราชูทิศ"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-contain select-none pointer-events-none ${className ?? ''}`}
    />
  );
}

export function BenchamaHeader({
  size = 'auth',
  align = 'center',
  compact = false,
}: BenchamaHeaderProps) {
  const isSplash = size === 'splash';
  const isResponsiveSplit = align === 'responsive' && !isSplash && !compact;

  if (compact) {
    return (
      <div className="flex items-center justify-center md:justify-start gap-3 text-left">
        <BenchamaEmblem className="h-[52px] w-auto sm:h-[58px] drop-shadow-[0_4px_12px_rgba(255,193,7,0.16)] shrink-0" />
        <h1 className="text-[20px] sm:text-[23px] leading-[1.18] font-bold tracking-[-0.02em] text-[#313538]">
          <span className="block">Welcome to</span>
          <span className="block">Benchamarachuthit</span>
        </h1>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col ${
        isResponsiveSplit
          ? 'items-center text-center md:items-start md:text-left'
          : 'items-center text-center'
      }`}
    >
      <BenchamaEmblem
        className={
          isSplash
            ? 'h-[112px] w-auto sm:h-[126px] mb-4 drop-shadow-[0_6px_18px_rgba(255,193,7,0.18)]'
            : isResponsiveSplit
              ? 'h-[96px] w-auto sm:h-[110px] md:h-[128px] lg:h-[144px] mb-3.5 md:mb-5 drop-shadow-[0_6px_18px_rgba(255,193,7,0.18)]'
              : 'h-[98px] w-auto sm:h-[112px] mb-3.5 drop-shadow-[0_4px_14px_rgba(255,193,7,0.16)]'
        }
      />
      <h1
        className={
          isSplash
            ? 'text-[30px] sm:text-[36px] leading-[1.18] font-bold tracking-[-0.02em] text-[#313538]'
            : isResponsiveSplit
              ? 'text-[28px] sm:text-[34px] md:text-[38px] lg:text-[46px] leading-[1.14] font-bold tracking-[-0.022em] text-[#313538]'
              : 'text-[28px] sm:text-[34px] leading-[1.18] font-bold tracking-[-0.02em] text-[#313538]'
        }
        style={{ textWrap: 'balance' }}
      >
        <span className="block">Welcome to</span>
        <span className="block">Benchamarachuthit</span>
      </h1>
    </div>
  );
}
