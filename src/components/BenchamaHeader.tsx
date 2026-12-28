import { useEffect, useState } from 'react';
import { BENCHAMA_EMBLEM_URL } from '../lib/benchamaAuth';

interface BenchamaHeaderProps {
  size?: 'auth' | 'splash';
  align?: 'center' | 'responsive';
  compact?: boolean;
  onEmblemLoaded?: () => void;
}

// Cache the resolved emblem URL so subsequent mounts show it instantaneously
let cachedEmblemSrc: string | null = null;
let inflightEmblemPromise: Promise<string | null> | null = null;

export function preloadBenchamaEmblem(maxRetries = 4): Promise<string | null> {
  if (cachedEmblemSrc) return Promise.resolve(cachedEmblemSrc);
  if (inflightEmblemPromise) return inflightEmblemPromise;

  inflightEmblemPromise = new Promise<string | null>((resolve) => {
    let attempt = 0;

    const tryLoad = () => {
      const candidate =
        attempt === 0 ? BENCHAMA_EMBLEM_URL : `${BENCHAMA_EMBLEM_URL}?r=${attempt}`;
      const img = new Image();
      img.decoding = 'async';

      const handleSuccess = () => {
        if (img.naturalWidth > 0) {
          cachedEmblemSrc = candidate;
          resolve(candidate);
        } else {
          handleFailure();
        }
      };

      const handleFailure = () => {
        if (attempt < maxRetries) {
          attempt += 1;
          const delay = Math.min(1800, 250 * attempt * attempt);
          window.setTimeout(tryLoad, delay);
        } else {
          inflightEmblemPromise = null;
          resolve(null);
        }
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(handleSuccess, handleSuccess);
        } else {
          handleSuccess();
        }
      };
      img.onerror = handleFailure;
      img.src = candidate;
    };

    tryLoad();
  });

  return inflightEmblemPromise;
}

export function BenchamaEmblem({
  className,
  onLoaded,
}: {
  className?: string;
  onLoaded?: () => void;
}) {
  const [readySrc, setReadySrc] = useState<string | null>(() => cachedEmblemSrc);

  useEffect(() => {
    if (readySrc) {
      onLoaded?.();
      return;
    }
    let active = true;
    void preloadBenchamaEmblem().then((url) => {
      if (!active) return;
      if (url) {
        setReadySrc(url);
      }
      onLoaded?.();
    });
    return () => {
      active = false;
    };
  }, [readySrc, onLoaded]);

  // Keep space reserved cleanly with NO broken img element until fully loaded
  if (!readySrc) {
    return (
      <div
        aria-hidden="true"
        className={`shrink-0 ${className ?? ''}`}
        style={{ aspectRatio: '1 / 1' }}
      />
    );
  }

  return (
    <img
      src={readySrc}
      alt="ตราโรงเรียนเบญจมราชูทิศ จังหวัดจันทบุรี"
      loading="eager"
      decoding="sync"
      fetchPriority="high"
      onError={() => {
        cachedEmblemSrc = null;
        inflightEmblemPromise = null;
        setReadySrc(null);
      }}
      className={`object-contain select-none pointer-events-none animate-benchama-fade-in ${className ?? ''}`}
    />
  );
}

export function BenchamaHeader({
  size = 'auth',
  align = 'center',
  compact = false,
  onEmblemLoaded,
}: BenchamaHeaderProps) {
  const isSplash = size === 'splash';
  const isResponsiveSplit = align === 'responsive' && !isSplash && !compact;

  if (compact) {
    return (
      <div className="flex items-center justify-center md:justify-start gap-3 text-left">
        <BenchamaEmblem
          onLoaded={onEmblemLoaded}
          className="h-[52px] w-auto sm:h-[58px] drop-shadow-[0_4px_12px_rgba(255,193,7,0.16)] shrink-0"
        />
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
        onLoaded={onEmblemLoaded}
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
