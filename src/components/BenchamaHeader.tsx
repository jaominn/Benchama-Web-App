import { useState } from 'react';
import { BENCHAMA_EMBLEM_URL } from '../lib/benchamaAuth';

interface BenchamaHeaderProps {
  size?: 'auth' | 'splash';
  align?: 'center' | 'responsive';
  compact?: boolean;
}

export function BenchamaEmblem({ className }: { className?: string }) {
  const [retryCount, setRetryCount] = useState(0);
  const src =
    retryCount === 0
      ? BENCHAMA_EMBLEM_URL
      : `${BENCHAMA_EMBLEM_URL}?r=${retryCount}`;

  return (
    <img
      src={src}
      alt="ตราโรงเรียนเบญจมราชูทิศ"
      loading="eager"
      decoding="sync"
      fetchPriority="high"
      onError={() => {
        if (retryCount < 2) {
          window.setTimeout(() => setRetryCount((n) => n + 1), 250);
        }
      }}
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
        <h1 className="text-[18.5px] sm:text-[21px] leading-[1.16] font-bold tracking-[-0.02em] text-[#313538]">
          <span className="block">Welcome to</span>
          <span className="block">Benchamarachuthit</span>
          <span className="block">Chanthaburi</span>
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
            ? 'text-[28px] sm:text-[34px] leading-[1.16] font-bold tracking-[-0.02em] text-[#313538]'
            : isResponsiveSplit
              ? 'text-[26px] sm:text-[32px] md:text-[36px] lg:text-[42px] leading-[1.14] font-bold tracking-[-0.022em] text-[#313538]'
              : 'text-[26px] sm:text-[31px] leading-[1.16] font-bold tracking-[-0.02em] text-[#313538]'
        }
        style={{ textWrap: 'balance' }}
      >
        <span className="block">Welcome to</span>
        <span className="block">Benchamarachuthit</span>
        <span className="block">Chanthaburi</span>
      </h1>
    </div>
  );
}
