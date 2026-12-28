import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  ImagePlus,
  MessageCircle,
  Newspaper,
  Play,
  RotateCw,
  Share2,
} from './AppIcons';
import { formatThaiDateTimeShort } from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import { useAppLanguage } from '../lib/benchamaI18n';
import { useAnimatedClose } from '../lib/useAnimatedClose';
import {
  fetchFacebookNews,
  fetchMoreFacebookNews,
  getCachedFacebookNews,
  getNewsImages,
  getPreviewCarouselNews,
  getRecentNews,
  NEWS_SOURCE_LABELS,
  NEWS_SOURCE_TITLES,
  SOCIAL_LINKS,
  type FacebookNewsSnapshot,
  type NewsItem,
  type NewsSource,
} from '../lib/benchamaNews';
import { NewsCardSkeletonList, NewsHeroSkeleton } from './Skeleton';
import { ViewportPortal } from './ViewportPortal';

export function safeExternalNewsUrl(url: string | undefined, fallback: string): string {
  if (!url) return fallback;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    // ignore invalid URL
  }
  return fallback;
}

export function useLiveNews() {
  const [snapshot, setSnapshot] = useState<FacebookNewsSnapshot | null>(() =>
    getCachedFacebookNews()
  );
  const [loading, setLoading] = useState<boolean>(() => {
    const cached = getCachedFacebookNews();
    return !cached || cached.items.length === 0;
  });

  useEffect(() => {
    let active = true;
    let retryTimer: number | null = null;

    const onUpdate = () => {
      if (!active) return;
      setSnapshot(getCachedFacebookNews());
      setLoading(false);
    };
    window.addEventListener(DATA_EVENTS.news, onUpdate);

    void fetchFacebookNews().then((snap) => {
      if (!active) return;
      setSnapshot(snap ?? getCachedFacebookNews());
      if (!snap || snap.items.length === 0) {
        retryTimer = window.setTimeout(() => {
          if (!active) return;
          void fetchFacebookNews(true).finally(() => {
            if (!active) return;
            setSnapshot(getCachedFacebookNews());
            setLoading(false);
          });
        }, 1600);
      } else {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.removeEventListener(DATA_EVENTS.news, onUpdate);
    };
  }, []);

  const refresh = () => {
    setLoading(true);
    void fetchFacebookNews(true).finally(() => {
      setSnapshot(getCachedFacebookNews());
      setLoading(false);
    });
  };

  return { snapshot, loading, refresh };
}

export function NewsImage({
  src,
  alt,
  className,
}: {
  src?: string;
  alt: string;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    setRetryCount(0);
  }, [src]);

  useEffect(() => {
    if (!src || failed) return;
    let active = true;
    let retryTimer: number | null = null;
    const candidate =
      retryCount === 0
        ? src
        : `${src}${src.includes('?') ? '&' : '?'}img_r=${retryCount}`;
    const img = new Image();
    const scheduleRetry = () => {
      if (!active) return;
      if (retryCount < 2) {
        retryTimer = window.setTimeout(() => {
          if (active) setRetryCount((n) => n + 1);
        }, 500 * (retryCount + 1));
      } else {
        setFailed(true);
      }
    };
    img.onload = () => {
      if (!active) return;
      if (img.naturalWidth > 0) {
        setLoaded(true);
      } else {
        scheduleRetry();
      }
    };
    img.onerror = scheduleRetry;
    img.src = candidate;
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [src, retryCount, failed]);

  if (!src || failed) return null;

  const displaySrc =
    retryCount === 0
      ? src
      : `${src}${src.includes('?') ? '&' : '?'}img_r=${retryCount}`;

  return (
    <div className="relative w-full h-full overflow-hidden">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 benchama-shimmer pointer-events-none"
        />
      )}
      {loaded && (
        <img
          src={displaySrc}
          alt={alt}
          loading="lazy"
          className={`${className} animate-benchama-fade-in`}
        />
      )}
    </div>
  );
}

export function formatVideoDuration(ms?: number | null): string | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return null;
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatCompactEngagement(value?: number): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  if (value >= 10000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(value);
}

export function NewsEngagementBar({
  item,
  className = '',
}: {
  item: Pick<NewsItem, 'reactionCount' | 'commentCount' | 'shareCount'>;
  className?: string;
}) {
  const reactions = formatCompactEngagement(item.reactionCount);
  const comments = formatCompactEngagement(item.commentCount);
  const shares = formatCompactEngagement(item.shareCount);
  if (!reactions && !comments && !shares) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 text-[12px] font-bold tabular-nums ${className}`}>
      {reactions && (
        <span className="h-8 px-3 rounded-full bg-rose-50/90 border border-rose-200/80 text-rose-600 inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <Heart className="w-3.5 h-3.5" />
          <span>{reactions}</span>
        </span>
      )}
      {comments && (
        <span className="h-8 px-3 rounded-full bg-slate-50 border border-slate-200/85 text-[#475569] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <MessageCircle className="w-3.5 h-3.5 text-[#5f7690]" />
          <span>{comments}</span>
        </span>
      )}
      {shares && (
        <span className="h-8 px-3 rounded-full bg-slate-50 border border-slate-200/85 text-[#475569] inline-flex items-center gap-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <Share2 className="w-3.5 h-3.5 text-[#5f7690]" />
          <span>{shares}</span>
        </span>
      )}
    </div>
  );
}

export function NewsMediaCarousel({
  item,
  href,
  maxHeightClass = 'max-h-[380px]',
  aspectClass = 'aspect-[4/3]',
  roundedClass = '',
}: {
  item: NewsItem;
  href: string;
  maxHeightClass?: string;
  aspectClass?: string;
  roundedClass?: string;
}) {
  const images = getNewsImages(item);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    setActiveIndex(0);
    setDragOffset(0);
    setIsDragging(false);
  }, [item.id]);

  if (images.length === 0) return null;

  const isMulti = images.length > 1;
  const safeIndex = Math.min(activeIndex, images.length - 1);
  const isVideo = item.attachmentType === 'video';
  const durationLabel = isVideo ? formatVideoDuration(item.videoDurationMs) : null;
  const totalAlbumCount =
    typeof item.albumPhotoCount === 'number' && item.albumPhotoCount > images.length
      ? item.albumPhotoCount
      : images.length;

  const goPrev = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setActiveIndex((prev) => (prev + 1) % images.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!isMulti) return;
    const t = e.touches[0];
    dragStartRef.current = { x: t.clientX, y: t.clientY, locked: null };
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        start.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      } else {
        return;
      }
    }
    if (start.locked === 'x') {
      setIsDragging(true);
      setDragOffset(Math.max(-140, Math.min(140, dx)));
      if (Math.abs(dx) > 10) didSwipeRef.current = true;
    }
  };

  const handleTouchEnd = () => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || start.locked !== 'x') {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }
    if (dragOffset <= -42) {
      setActiveIndex((prev) => (prev + 1) % images.length);
    } else if (dragOffset >= 42) {
      setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
    }
    setIsDragging(false);
    setDragOffset(0);
  };

  return (
    <div className="space-y-2">
      <div
        className={`relative w-full overflow-hidden bg-slate-100 select-none ${isMulti ? 'touch-pan-y' : ''} ${roundedClass}`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (didSwipeRef.current) {
              e.preventDefault();
              didSwipeRef.current = false;
            }
          }}
          className="block w-full"
        >
          <div
            className="flex w-full"
            style={{
              transform: `translate3d(calc(-${safeIndex * 100}% + ${dragOffset}px), 0, 0)`,
              transition: isDragging
                ? 'none'
                : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {images.map((src, idx) => (
              <div
                key={`${item.id}-img-${idx}`}
                className={`relative w-full shrink-0 bg-slate-100 overflow-hidden ${aspectClass} ${maxHeightClass}`}
              >
                <div className="absolute inset-0">
                  <NewsImage
                    src={src}
                    alt={images.length > 1 ? `${item.title} (${idx + 1}/${images.length})` : item.title}
                    className="w-full h-full object-cover object-center block"
                  />
                </div>
              </div>
            ))}
          </div>

          {isVideo && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/15 pointer-events-none">
              <span className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-md text-white shadow-[0_8px_24px_rgba(0,0,0,0.3)] flex items-center justify-center">
                <Play className="w-6 h-6 ml-0.5" />
              </span>
            </div>
          )}
        </a>

        {isVideo && (
          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums pointer-events-none">
            <Play className="w-3 h-3" />
            <span>{durationLabel ?? 'วิดีโอ'}</span>
          </div>
        )}

        {!isVideo && isMulti && (
          <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums pointer-events-none">
            <ImagePlus className="w-3 h-3" />
            <span>
              {safeIndex + 1}/{images.length}
              {totalAlbumCount > images.length ? ` (จาก ${totalAlbumCount} รูป)` : ''}
            </span>
          </div>
        )}

        {isMulti && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="รูปก่อนหน้า"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white backdrop-blur-md shadow-[0_4px_12px_rgba(15,23,42,0.18)] text-[#1e293b] flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="รูปถัดไป"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white backdrop-blur-md shadow-[0_4px_12px_rgba(15,23,42,0.18)] text-[#1e293b] flex items-center justify-center cursor-pointer active:scale-95 transition"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </>
        )}
      </div>

      {isMulti && (
        <div className="flex items-center justify-center gap-1.5 px-1">
          {images.map((_, dotIdx) => (
            <button
              key={`${item.id}-dot-${dotIdx}`}
              type="button"
              aria-label={`ดูรูปที่ ${dotIdx + 1}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActiveIndex(dotIdx);
              }}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                dotIdx === safeIndex
                  ? 'w-5 bg-[var(--app-accent)]'
                  : 'w-1.5 bg-[#cbd5e1] hover:bg-[#94a3b8]'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Full-screen dedicated article reader page (no popup dialog, no tabs).
 */
export function NewsArticlePage({
  item,
  onClose,
}: {
  item: NewsItem;
  onClose: () => void;
}) {
  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const sourceTitle = NEWS_SOURCE_TITLES[item.source];
  const targetUrl = safeExternalNewsUrl(item.url, SOCIAL_LINKS[item.source].facebook);
  const imgs = getNewsImages(item);
  const isVideo = item.attachmentType === 'video';
  const durationLabel = isVideo ? formatVideoDuration(item.videoDurationMs) : null;
  const totalPhotos = Math.max(imgs.length, item.albumPhotoCount ?? 0);
  const isAlbum = !isVideo && (totalPhotos > 1 || item.attachmentType === 'album');

  return (
    <ViewportPortal lockScroll>
      <div
        role="region"
        aria-label={item.title}
        className={`fixed inset-0 z-[105] benchama-backdrop flex flex-col ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <div className="max-w-[720px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={triggerClose}
              aria-label="ย้อนกลับ"
              className="w-[48px] h-[48px] benchama-capsule flex items-center justify-center text-[#1e293b] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <div className="text-center min-w-0">
              <h1 className="text-[17.5px] font-bold text-[#1e293b] truncate leading-tight">
                {sourceTitle}
              </h1>
              {!item.isPhotoOnly && (
                <p className="text-[11.5px] text-[#5f7690] truncate">
                  {formatThaiDateTimeShort(item.dateIso)}
                </p>
              )}
            </div>
            <a
              href={targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="เปิดโพสต์ต้นทางบน Facebook"
              className="w-[48px] h-[48px] benchama-capsule flex items-center justify-center text-[#1e293b] shrink-0"
            >
              <ExternalLink className="w-5 h-5" />
            </a>
          </div>
        </header>

        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 pt-6 pb-20 benchama-edge-fade-y"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 4rem)' }}
        >
          <article className="max-w-[720px] mx-auto benchama-card overflow-hidden animate-benchama-card">
            <NewsMediaCarousel
              item={item}
              href={targetUrl}
              aspectClass="aspect-[16/10]"
              maxHeightClass="max-h-[420px]"
            />
            <div className="p-5 sm:p-6 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-[#64748b]">
                <span className="px-2.5 py-0.5 rounded-full bg-[#f5f6f8] text-[#313538] font-bold text-[11.5px]">
                  {NEWS_SOURCE_LABELS[item.source]}
                </span>
                {isVideo && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#eef5ff] text-[var(--app-accent)] font-bold text-[11.5px]">
                    <Play className="w-3 h-3" />
                    <span>{durationLabel ? `วิดีโอ · ${durationLabel}` : 'วิดีโอ'}</span>
                  </span>
                )}
                {isAlbum && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#f5f6f8] text-[#313538] font-bold text-[11.5px]">
                    <ImagePlus className="w-3 h-3" />
                    <span>{totalPhotos} รูป</span>
                  </span>
                )}
              </div>

              <h2 className="text-[20px] sm:text-[22px] font-bold text-[#1e293b] leading-snug">
                {item.title}
              </h2>

              <p className="text-[15px] text-[#334155] leading-relaxed whitespace-pre-line">
                {item.summary}
              </p>

              <NewsEngagementBar item={item} className="pt-1" />

              <div className="pt-2">
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="benchama-primary-btn w-full h-[48px] text-[14.5px] font-bold flex items-center justify-center gap-2"
                >
                  <span>
                    {isVideo ? 'เปิดดูวิดีโอบน Facebook' : 'เปิดดูโพสต์ต้นทางบน Facebook'}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </ViewportPortal>
  );
}

function NewsUnavailableEmblem({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`relative mx-auto flex items-center justify-center bg-gradient-to-b from-[#f8fafc] to-[#eef3f9] ring-1 ring-inset ring-slate-900/[0.06] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] ${
        compact ? 'w-[54px] h-[54px] rounded-[18px]' : 'w-[68px] h-[68px] rounded-[22px]'
      }`}
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={compact ? 'w-[28px] h-[28px]' : 'w-[34px] h-[34px]'}
      >
        <rect
          x="7"
          y="8.5"
          width="26"
          height="23"
          rx="5.5"
          className="fill-white stroke-[#cbd5e1]"
          strokeWidth="1.6"
        />
        <rect x="11.5" y="13.5" width="9.5" height="6.5" rx="2" className="fill-[#e2e8f0]" />
        <path
          d="M23.5 14.75h5M23.5 18.25h4M11.5 24h17M11.5 27.5h11.5"
          stroke="#94a3b8"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <circle
          cx="30.5"
          cy="29.5"
          r="6.25"
          className="fill-white"
        />
        <circle
          cx="30.5"
          cy="29.5"
          r="4.75"
          className="fill-[#f1f5f9] stroke-[#94a3b8]"
          strokeWidth="1.5"
        />
        <path
          d="M28.6 31.4l3.8-3.8"
          stroke="#64748b"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * Large animated news preview card shared across both Home and Explore screens.
 */
export function FeaturedNewsPreviewCard({
  onOpenSource,
  title = 'ข่าวสาร',
  fillHeight = false,
}: {
  onOpenSource?: (source: NewsSource) => void;
  title?: string;
  fillHeight?: boolean;
}) {
  const { loading, refresh } = useLiveNews();
  const items = getPreviewCarouselNews();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [detailItem, setDetailItem] = useState<NewsItem | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    if (items.length <= 1 || isDragging) return;
    const timer = window.setInterval(() => {
      setDirection('next');
      setIndex((prev) => (prev + 1) % items.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [items.length, isDragging]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (items.length <= 1) return;
    const t = e.touches[0];
    dragStartRef.current = { x: t.clientX, y: t.clientY, locked: null };
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const t = e.touches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        start.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      } else {
        return;
      }
    }
    if (start.locked === 'x') {
      setIsDragging(true);
      setDragOffset(Math.max(-140, Math.min(140, dx)));
      if (Math.abs(dx) > 10) didSwipeRef.current = true;
    }
  };

  const handleTouchEnd = () => {
    const start = dragStartRef.current;
    dragStartRef.current = null;
    if (!start || start.locked !== 'x') {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }
    const threshold = 42;
    if (dragOffset <= -threshold) {
      setDirection('next');
      setIndex((prev) => (prev + 1) % items.length);
    } else if (dragOffset >= threshold) {
      setDirection('prev');
      setIndex((prev) => (prev - 1 + items.length) % items.length);
    }
    setIsDragging(false);
    setDragOffset(0);
  };

  const currentIdx = items.length > 0 ? index % items.length : 0;
  const current = items[currentIdx];

  if (!current) {
    if (loading) {
      return (
        <div className={`space-y-2.5 ${fillHeight ? 'md:h-full md:flex md:flex-col md:min-h-0' : ''}`}>
          <div className="h-[48px] flex items-center justify-between gap-2 px-1 shrink-0">
            <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1e293b] leading-none">{title}</h2>
          </div>
          <NewsHeroSkeleton fillHeight={fillHeight} />
        </div>
      );
    }
    return (
      <div className={`space-y-2.5 ${fillHeight ? 'md:h-full md:flex md:flex-col md:min-h-0' : ''}`}>
        <div className="h-[48px] flex items-center justify-between gap-2 px-1 shrink-0">
          <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1e293b] leading-none">{title}</h2>
          <button
            type="button"
            onClick={refresh}
            aria-label="โหลดข่าวสารใหม่"
            className="w-[44px] h-[44px] benchama-capsule text-[#1e293b] flex items-center justify-center cursor-pointer shrink-0"
          >
            <RotateCw className="w-[18px] h-[18px]" />
          </button>
        </div>
        <div
          className={`benchama-card bg-white overflow-hidden flex flex-col justify-between px-5 py-5 sm:px-6 sm:py-6 ${
            fillHeight
              ? 'min-h-[352px] sm:min-h-[376px] md:flex-1 md:min-h-[344px]'
              : 'min-h-[352px] sm:min-h-[376px] md:min-h-[396px] lg:min-h-[412px]'
          }`}
        >
          <div className="flex-1 flex flex-col items-center justify-center text-center py-2">
            <NewsUnavailableEmblem compact />
            <h3 className="mt-3.5 text-[16.5px] sm:text-[17.5px] font-bold tracking-[-0.015em] text-[#0f172a] [text-wrap:balance]">
              ไม่สามารถโหลดข่าวสารได้ในขณะนี้
            </h3>
            <p className="mt-1.5 text-[13px] text-[#64748b] leading-[1.55] max-w-[275px] [text-wrap:balance]">
              การเชื่อมต่อขัดข้องชั่วคราว ลองโหลดใหม่อีกครั้ง หรือดูประกาศล่าสุดได้จากเพจทางการ
            </p>
            <button
              type="button"
              onClick={refresh}
              className="mt-4 benchama-primary-btn h-[42px] px-5 text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-4 h-4" />
              <span>ลองโหลดอีกครั้ง</span>
            </button>
          </div>

          <div className="mt-4 shrink-0">
            <div className="rounded-[18px] bg-[#f7f9fc] border border-slate-200/70 divide-y divide-slate-200/65 overflow-hidden">
              {(
                [
                  {
                    key: 'school',
                    label: 'เพจโรงเรียนเบญจมฯ',
                    url: SOCIAL_LINKS.school.facebook,
                    dotClass: 'bg-[#e0f2fe] text-[#0369a1]',
                  },
                  {
                    key: 'pr',
                    label: 'ประชาสัมพันธ์โรงเรียน',
                    url: SOCIAL_LINKS.pr.facebook,
                    dotClass: 'bg-[#dcfce7] text-[#15803d]',
                  },
                  {
                    key: 'council',
                    label: 'สภานักเรียนฯ',
                    url: SOCIAL_LINKS.council.facebook,
                    dotClass: 'bg-[#fef3c7] text-[#b45309]',
                  },
                ] as const
              ).map((ch) => (
                <a
                  key={ch.key}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-[44px] px-3.5 flex items-center justify-between gap-3 hover:bg-white/90 active:bg-white transition-colors"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-[9px] flex items-center justify-center shrink-0 ${ch.dotClass}`}
                    >
                      <Newspaper className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[13.5px] font-semibold text-[#1e293b] truncate">
                      {ch.label}
                    </span>
                  </span>
                  <ExternalLink className="w-4 h-4 text-[#94a3b8] shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const sourceLabel = NEWS_SOURCE_LABELS[current.source];
  const currentImages = getNewsImages(current);
  const currentIsVideo = current.attachmentType === 'video';
  const currentVideoDuration = currentIsVideo ? formatVideoDuration(current.videoDurationMs) : null;
  const currentPhotoCount = Math.max(currentImages.length, current.albumPhotoCount ?? 0);
  const currentIsAlbum = !currentIsVideo && (currentPhotoCount > 1 || current.attachmentType === 'album');
  const parsedDate = new Date(current.dateIso);
  const dateLabel =
    !current.isPhotoOnly && !Number.isNaN(parsedDate.getTime())
      ? `${parsedDate.getFullYear()}.${String(parsedDate.getMonth() + 1).padStart(2, '0')}.${String(parsedDate.getDate()).padStart(2, '0')}`
      : null;

  const trimmedSummary = current.summary?.trim() || '';
  const showSummary = trimmedSummary.length > 0 && trimmedSummary !== current.title.trim();

  const sourceBadgeClass =
    current.source === 'pr'
      ? 'text-[#059669]'
      : current.source === 'council'
        ? 'text-[#b45309]'
        : 'text-[var(--app-accent)]';

  const noImageToneGradient =
    current.source === 'pr'
      ? 'from-[#ecfdf5] via-[#f4fbf8] to-white'
      : current.source === 'council'
        ? 'from-[#fefce8] via-[#fffdf2] to-white'
        : 'from-[#eef5ff] via-[#f6faff] to-white';

  return (
    <div className={`space-y-2.5 ${fillHeight ? 'md:h-full md:flex md:flex-col md:min-h-0' : ''}`}>
      <div className="h-[48px] flex items-center justify-between gap-2 px-1 shrink-0">
        <h2 className="text-[18px] sm:text-[19px] font-bold text-[#1e293b] leading-none">{title}</h2>
        {items.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDirection('prev');
                setIndex((prev) => (prev - 1 + items.length) % items.length);
              }}
              aria-label="ข่าวก่อนหน้า"
              className="w-[48px] h-[48px] benchama-capsule text-[#1e293b] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('next');
                setIndex((prev) => (prev + 1) % items.length);
              }}
              aria-label="ข่าวถัดไป"
              className="w-[48px] h-[48px] benchama-capsule text-[#1e293b] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={2.3} />
            </button>
          </div>
        )}
      </div>

      <article
        onClick={() => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          setDetailItem(current);
        }}
        className={`relative benchama-card overflow-hidden select-none touch-pan-y cursor-pointer flex flex-col ${
          fillHeight
            ? 'h-[352px] sm:h-[376px] md:h-auto md:flex-1 md:min-h-[344px]'
            : 'h-[352px] sm:h-[376px] md:h-[396px] lg:h-[412px]'
        }`}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={{
          transform: dragOffset ? `translate3d(${dragOffset * 0.45}px, 0, 0)` : undefined,
          transition: isDragging
            ? 'none'
            : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Animated slide body with full-bleed image and bottom-up white gradient */}
        <div
          key={current.id}
          className={`relative flex-1 min-h-0 flex flex-col justify-end overflow-hidden ${
            direction === 'prev'
              ? 'animate-benchama-news-prev'
              : 'animate-benchama-news-next'
          }`}
        >
          {/* Full-bleed background photo layer */}
          <div className="absolute inset-0 bg-[#eef2f6]">
            {currentImages[0] ? (
              <NewsImage
                src={currentImages[0]}
                alt={current.title}
                className="w-full h-full object-cover object-center block"
              />
            ) : (
              <div
                className={`w-full h-full bg-gradient-to-br ${noImageToneGradient} flex items-center justify-center pb-28 text-[#94a3b8]/70`}
              >
                <Newspaper className="w-11 h-11" />
              </div>
            )}

            {currentIsVideo && (
              <div className="absolute inset-0 pb-24 flex items-center justify-center bg-black/12 pointer-events-none">
                <span className="w-12 h-12 rounded-full bg-black/52 backdrop-blur-md text-white shadow-[0_6px_18px_rgba(0,0,0,0.28)] flex items-center justify-center">
                  <Play className="w-5 h-5 ml-0.5" />
                </span>
              </div>
            )}
          </div>

          {/* Floating capsule source badge */}
          <span
            className={`absolute top-3 left-3 z-10 px-3 py-1 rounded-full bg-white/92 backdrop-blur-md shadow-[0_2px_10px_rgba(15,23,42,0.14)] text-[11px] font-bold leading-none inline-flex items-center max-w-[calc(100%-1.5rem)] truncate ${sourceBadgeClass}`}
          >
            {sourceLabel}
          </span>

          {/* Silk-smooth optical white gradient (seamless overlap with card base) */}
          <div className="relative z-10 pt-24 px-5 pb-3 -mb-px benchama-smooth-white-fade">
            <div className="h-[106px] sm:h-[112px] flex flex-col justify-end gap-1 overflow-hidden">
              {(dateLabel || currentIsVideo || currentIsAlbum) && (
                <p className="text-[11.5px] font-medium text-[#64748b] truncate shrink-0 leading-[1.35]">
                  {dateLabel && <span>{dateLabel}</span>}
                  {currentIsVideo && (
                    <span>
                      {dateLabel ? ' · ' : ''}วิดีโอ{currentVideoDuration ? ` ${currentVideoDuration}` : ''}
                    </span>
                  )}
                  {currentIsAlbum && (
                    <span>
                      {dateLabel || currentIsVideo ? ' · ' : ''}{currentPhotoCount} รูป
                    </span>
                  )}
                </p>
              )}

              <h3 className="text-[15.5px] sm:text-[16.5px] font-bold text-[#14202c] leading-[1.35] line-clamp-2 shrink-0">
                {current.title}
              </h3>

              {showSummary && (
                <p className="text-[13px] sm:text-[13.5px] text-[#475569] leading-[1.42] line-clamp-2">
                  {trimmedSummary}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Pagination indicator dots inside the bottom of the white card frame */}
        {items.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-20 -mt-[2px] bg-white px-5 pt-[6px] pb-3.5 flex items-center justify-center gap-1.5 shrink-0 cursor-default"
          >
            {items.map((it, dotIdx) => (
              <button
                key={it.id}
                type="button"
                aria-label={`ไปที่ข่าวที่ ${dotIdx + 1}`}
                onClick={() => {
                  setDirection(dotIdx < currentIdx ? 'prev' : 'next');
                  setIndex(dotIdx);
                }}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  dotIdx === currentIdx
                    ? 'w-5 bg-[var(--app-accent)]'
                    : 'w-1.5 bg-[#cbd5e1] hover:bg-[#94a3b8]'
                }`}
              />
            ))}
          </div>
        )}
      </article>

      {detailItem && (
        <NewsArticlePage
          item={detailItem}
          onClose={() => setDetailItem(null)}
        />
      )}
    </div>
  );
}

export function HomeNewsSection({
  onOpenSource,
}: {
  onOpenSource: (source: NewsSource) => void;
}) {
  const { t } = useAppLanguage();
  return (
    <section className="space-y-3 md:h-full md:flex md:flex-col md:min-h-0 md:space-y-0">
      <FeaturedNewsPreviewCard fillHeight onOpenSource={onOpenSource} />

      <div className="md:hidden benchama-edge-fade-x-mobile -mx-5 sm:-mx-6 px-5 sm:px-6 pt-2.5 pb-6 -mt-1 -mb-4 overflow-x-auto benchama-no-scrollbar">
        <div className="flex items-stretch gap-3 min-w-max">
          <button
            type="button"
            onClick={() => onOpenSource('school')}
            className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer shrink-0"
          >
            <span className="w-[44px] h-[44px] rounded-full bg-[#e0f2fe] text-[#075985] flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold text-[#2b3036] leading-tight whitespace-nowrap md:truncate">
                {t('ข่าวสารเบญจม', 'School News')}
              </span>
              <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 whitespace-nowrap md:truncate">
                {t('เพจโรงเรียน', 'Official page')}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSource('council')}
            className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer shrink-0"
          >
            <span className="w-[44px] h-[44px] rounded-full bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold text-[#2b3036] leading-tight whitespace-nowrap md:truncate">
                {t('สภานักเรียนฯ', 'Student Council')}
              </span>
              <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 whitespace-nowrap md:truncate">
                {t('กิจกรรม & ประกาศ', 'Events & notices')}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSource('pr')}
            className="benchama-capsule h-[62px] pl-[9px] pr-4 flex items-center gap-3 min-w-0 text-left cursor-pointer shrink-0"
          >
            <span className="w-[44px] h-[44px] rounded-full bg-[#dcfce7] text-[#166534] flex items-center justify-center shrink-0">
              <Newspaper className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold text-[#2b3036] leading-tight whitespace-nowrap md:truncate">
                {t('ประชาสัมพันธ์', 'PR Club')}
              </span>
              <span className="block text-[11.5px] text-[#6d7e91] leading-tight mt-0.5 whitespace-nowrap md:truncate">
                {t('ข่าวเพจชุมนุมฯ', 'Club updates')}
              </span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

const INITIAL_BATCH_SIZE = 4;

export function NewsModal({
  source,
  onClose,
}: {
  source: NewsSource;
  onClose: () => void;
}) {
  const [showSocialPicker, setShowSocialPicker] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<NewsItem | null>(null);
  const { snapshot, loading, refresh } = useLiveNews();
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const meta = snapshot?.sources[source];
  const allItems = getRecentNews(source, 30);
  const items = allItems.slice(0, visibleCount);
  const hasRemoteMore = Boolean(snapshot?.nextCursor?.[source]);
  const hasLocalMore = visibleCount < allItems.length;

  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [source]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || (!hasLocalMore && !hasRemoteMore) || loadingMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (hasLocalMore) {
          setVisibleCount((prev) => prev + INITIAL_BATCH_SIZE);
        } else if (hasRemoteMore) {
          setLoadingMore(true);
          void fetchMoreFacebookNews(source).finally(() => {
            setVisibleCount((prev) => prev + 10);
            setLoadingMore(false);
          });
        }
      },
      { rootMargin: '180px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasLocalMore, hasRemoteMore, loadingMore, source]);

  const { isClosing, triggerClose } = useAnimatedClose(onClose);
  const title = NEWS_SOURCE_TITLES[source];
  const fallbackFbUrl = SOCIAL_LINKS[source].facebook;
  const officialFbUrl = safeExternalNewsUrl(meta?.canonicalUrl || meta?.shareUrl, fallbackFbUrl);

  return (
    <ViewportPortal lockScroll>
      <div
        className={`fixed inset-0 z-[95] benchama-backdrop flex flex-col ${
          isClosing ? 'animate-benchama-slide-right-exit' : 'animate-benchama-slide-right'
        }`}
      >
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.2rem)' }}
        >
          <div className="max-w-[700px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={triggerClose}
              aria-label="ย้อนกลับ"
              className="w-[48px] h-[48px] benchama-capsule flex items-center justify-center text-[#1e293b] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-6 h-6" strokeWidth={2.3} />
            </button>
            <div className="text-center min-w-0">
              <h1 className="text-[18px] font-bold text-[#1e293b] truncate">{title}</h1>
              <p className="text-[11.5px] text-[#5f7690]">
                {allItems.length > 0 && allItems.every((i) => i.isPhotoOnly)
                  ? 'ภาพอัปเดตล่าสุดจากเพจ Facebook'
                  : 'โพสต์และวิดีโอล่าสุดจากเพจ Facebook'}
              </p>
            </div>
            {source === 'council' ? (
              <button
                type="button"
                onClick={() => setShowSocialPicker(true)}
                className="benchama-primary-btn h-[42px] px-4 text-[13px] font-bold shrink-0 cursor-pointer"
              >
                ดูทั้งหมด
              </button>
            ) : (
              <a
                href={officialFbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="benchama-primary-btn h-[42px] px-4 text-[13px] font-bold shrink-0 flex items-center"
              >
                ดูทั้งหมด
              </a>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-24 pt-6 benchama-edge-fade-y">
          <div className="max-w-[700px] mx-auto space-y-3 benchama-stagger">
            {meta && (meta.coverUrl || meta.description) && (
              <div className="benchama-card overflow-hidden">
                {meta.coverUrl && (
                  <NewsImage
                    src={meta.coverUrl}
                    alt={meta.pageName}
                    className="w-full max-h-[200px] object-cover bg-slate-100"
                  />
                )}
                <div className="p-4 flex items-start gap-3">
                  {meta.avatarUrl && (
                    <NewsImage
                      src={meta.avatarUrl}
                      alt={meta.pageName}
                      className="w-12 h-12 rounded-full object-cover shrink-0 bg-slate-100 ring-2 ring-white"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[15px] font-bold text-[#1e293b] leading-snug">
                      {meta.pageName}
                    </p>
                    {meta.description && (
                      <p className="text-[12.5px] text-[#64748b] leading-relaxed line-clamp-3">
                        {meta.description}
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      <a
                        href={officialFbUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12.5px] font-bold text-[var(--app-accent)]"
                      >
                        <span>เปิดเพจ Facebook</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={refresh}
                        className="text-[12px] font-semibold text-[#64748b] hover:text-[#1e293b] cursor-pointer"
                      >
                        รีเฟรช
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {allItems.length > 0 && allItems.every((i) => i.isPhotoOnly) && (
              <p className="px-2 text-[12px] text-[#64748b] leading-relaxed">
                Facebook แสดงเฉพาะภาพอัปเดตล่าสุดเมื่อดึงข้อมูลโดยไม่เข้าสู่ระบบ แตะที่แต่ละรายการเพื่อเปิดดูโพสต์ฉบับเต็มบนเพจ Facebook
              </p>
            )}

            {loading && allItems.length === 0 ? (
              <NewsCardSkeletonList count={3} />
            ) : allItems.length === 0 ? (
              <div className="benchama-card bg-white px-6 py-11 sm:py-14 flex flex-col items-center justify-center text-center">
                <NewsUnavailableEmblem />
                <h2 className="mt-5 text-[18px] sm:text-[19.5px] font-bold tracking-[-0.015em] text-[#0f172a] [text-wrap:balance]">
                  ไม่สามารถโหลดข่าวสารได้ในขณะนี้
                </h2>
                <p className="mt-2 text-[13.5px] sm:text-[14px] text-[#64748b] leading-[1.6] max-w-[330px] [text-wrap:balance]">
                  การเชื่อมต่อกับ {title} ขัดข้องชั่วคราว ลองดึงข้อมูลใหม่อีกครั้ง หรือเปิดดูโพสต์ล่าสุดได้โดยตรง
                </p>
                <div className="mt-6 w-full max-w-[320px] flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={refresh}
                    className="benchama-primary-btn h-[46px] px-6 text-[14px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCw className="w-4 h-4" />
                    <span>ลองโหลดอีกครั้ง</span>
                  </button>
                  <a
                    href={officialFbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-[46px] px-5 rounded-full bg-[#f1f5f9] hover:bg-[#e7edf5] text-[#0f172a] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors benchama-press whitespace-nowrap shrink-0"
                  >
                    <span>เปิดบน Facebook</span>
                    <ExternalLink className="w-4 h-4 text-[#64748b]" />
                  </a>
                </div>
              </div>
            ) : (
              <>
                {items.map((item) => {
                  const postUrl = safeExternalNewsUrl(item.url, officialFbUrl);
                  const imgs = getNewsImages(item);
                  const isVideo = item.attachmentType === 'video';
                  const durationLabel = isVideo ? formatVideoDuration(item.videoDurationMs) : null;
                  const totalPhotos = Math.max(imgs.length, item.albumPhotoCount ?? 0);
                  const isAlbum = !isVideo && (totalPhotos > 1 || item.attachmentType === 'album');

                  return (
                    <article key={item.id} className="benchama-card overflow-hidden">
                      <NewsMediaCarousel
                        item={item}
                        href={postUrl}
                        aspectClass="aspect-[4/3]"
                        maxHeightClass="max-h-[380px]"
                      />
                      <div className="p-4 sm:p-5 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium text-[#64748b]">
                          {!item.isPhotoOnly && (
                            <span>{formatThaiDateTimeShort(item.dateIso)}</span>
                          )}
                          {isVideo && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#eef5ff] text-[var(--app-accent)] font-bold text-[11px]">
                              <Play className="w-2.5 h-2.5" />
                              <span>{durationLabel ? `วิดีโอ · ${durationLabel}` : 'วิดีโอ'}</span>
                            </span>
                          )}
                          {isAlbum && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] font-bold text-[11px]">
                              <ImagePlus className="w-2.5 h-2.5" />
                              <span>{totalPhotos} รูป</span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedArticle(item)}
                          className="block w-full text-left space-y-2 cursor-pointer"
                        >
                          <h3 className="text-[15.5px] font-bold text-[#1e293b] leading-snug hover:text-[var(--app-accent)] transition-colors">
                            {item.title}
                          </h3>
                          <p className="text-[13.5px] text-[#475569] leading-relaxed whitespace-pre-line line-clamp-4">
                            {item.summary}
                          </p>
                        </button>
                        <NewsEngagementBar item={item} className="pt-0.5" />
                        <div className="pt-1.5 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedArticle(item)}
                            className="h-9 px-4 rounded-full bg-[#f8fafc] hover:bg-[#f1f5f9] border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] text-[13px] font-bold text-[#1e293b] hover:text-[var(--app-accent)] inline-flex items-center gap-1 transition cursor-pointer benchama-press"
                          >
                            <span>อ่านรายละเอียด</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <a
                            href={postUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-9 px-4 rounded-full bg-[#eef5ff] hover:bg-[#dfeaff] border border-[var(--app-accent)]/25 shadow-[0_1px_3px_rgba(15,23,42,0.04)] text-[13px] font-bold text-[var(--app-accent)] inline-flex items-center gap-1.5 transition benchama-press"
                          >
                            <span>
                              {isVideo ? 'เปิดดูวิดีโอบน Facebook' : 'เปิดดูโพสต์บน Facebook'}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}

                <div ref={sentinelRef} className="py-4 flex flex-col items-center gap-2 text-center">
                  {loadingMore || hasLocalMore ? (
                    <p className="text-[12.5px] font-medium text-[#64748b]">
                      กำลังโหลดข่าวสารเพิ่มเติม…
                    </p>
                  ) : (
                    <a
                      href={officialFbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-5 rounded-full bg-white hover:bg-[#f8fbff] border border-slate-200/90 shadow-[0_2px_6px_rgba(15,23,42,0.05)] inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--app-accent)] transition benchama-press"
                    >
                      <span>ดูโพสต์เก่าทั้งหมดบน Facebook</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {selectedArticle && (
          <NewsArticlePage
            item={selectedArticle}
            onClose={() => setSelectedArticle(null)}
          />
        )}

        {showSocialPicker && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setShowSocialPicker(false)}
            className="fixed inset-0 z-[105] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[340px] p-5 space-y-2.5"
            >
              <h3 className="text-[17px] font-bold text-[#1e293b] text-center mb-1">
                เลือกช่องทางของสภานักเรียน
              </h3>
              {(
                [
                  { label: 'Facebook', url: officialFbUrl },
                  { label: 'Instagram', url: SOCIAL_LINKS.council.instagram },
                  { label: 'TikTok', url: SOCIAL_LINKS.council.tiktok },
                ] as const
              ).map((ch) => (
                <a
                  key={ch.label}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-11 rounded-full bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#1e293b] text-[14.5px] font-bold flex items-center justify-center gap-2"
                >
                  <span>{ch.label}</span>
                  <ExternalLink className="w-4 h-4 text-[#64748b]" />
                </a>
              ))}
              <button
                type="button"
                onClick={() => setShowSocialPicker(false)}
                className="w-full h-10 rounded-full text-[13.5px] font-medium text-[#64748b] cursor-pointer"
              >
                ปิด
              </button>
            </div>
          </div>
        )}
      </div>
    </ViewportPortal>
  );
}
