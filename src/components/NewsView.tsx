import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Newspaper,
  X,
} from './AppIcons';
import { formatThaiDateTimeShort } from '../lib/benchamaData';
import { DATA_EVENTS } from '../lib/benchamaEvents';
import {
  fetchFacebookNews,
  fetchMoreFacebookNews,
  getCachedFacebookNews,
  getPreviewCarouselNews,
  getRecentNews,
  NEWS_SOURCE_LABELS,
  NEWS_SOURCE_TITLES,
  SOCIAL_LINKS,
  type FacebookNewsSnapshot,
  type NewsItem,
  type NewsSource,
} from '../lib/benchamaNews';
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
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

/**
 * Large animated news preview card shared across both Home and Explore screens.
 */
export function FeaturedNewsPreviewCard({
  onOpenSource,
  title = 'ข่าวสาร',
}: {
  onOpenSource?: (source: NewsSource) => void;
  title?: string;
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
        <div className="space-y-2.5">
          <div className="h-9 flex items-center justify-between gap-2 px-1">
            <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">{title}</h2>
          </div>
          <div className="benchama-card overflow-hidden">
            <div className="h-[175px] bg-gradient-to-br from-[#eff6ff] to-[#e0ecff] animate-pulse flex items-center justify-center">
              <Newspaper className="w-10 h-10 text-[#93c5fd]" />
            </div>
            <div className="p-4 space-y-2">
              <p className="text-[12px] font-bold text-[var(--app-accent)]">แนะนำข่าวสาร</p>
              <p className="text-[14px] text-[#64748b]">กำลังดึงข่าวสารและภาพล่าสุดจาก Facebook…</p>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-2.5">
        <div className="h-9 flex items-center justify-between gap-2 px-1">
          <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">{title}</h2>
          <button
            type="button"
            onClick={refresh}
            className="text-[12.5px] font-bold text-[var(--app-accent)] cursor-pointer"
          >
            รีเฟรช
          </button>
        </div>
        <div className="benchama-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-[var(--app-accent)]">
            <Newspaper className="w-5 h-5" />
            <p className="text-[13px] font-bold">แนะนำข่าวสาร</p>
          </div>
          <p className="text-[15.5px] font-bold text-[#1e293b]">
            ติดตามข่าวสารล่าสุดจากเพจเบญจมราชูทิศ ประชาสัมพันธ์ และสภานักเรียนฯ
          </p>
          <p className="text-[13px] text-[#64748b] leading-relaxed">
            แตะเพื่อเปิดดูโพสต์และประกาศล่าสุดโดยตรงบนเพจ Facebook ทางการ หรือลองดึงข่าวอีกครั้ง
          </p>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <a
              href={SOCIAL_LINKS.pr.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 rounded-full bg-[var(--app-accent)] text-white text-[13px] font-bold flex items-center justify-center gap-1.5"
            >
              <span>ประชาสัมพันธ์</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={SOCIAL_LINKS.school.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[13px] font-bold flex items-center justify-center gap-1.5"
            >
              <span>เพจเบญจมฯ</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={SOCIAL_LINKS.council.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[13px] font-bold flex items-center justify-center gap-1.5"
            >
              <span>สภานักเรียนฯ</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={refresh}
              className="h-10 rounded-full bg-[#f1f5f9] text-[#334155] text-[13px] font-bold flex items-center justify-center cursor-pointer benchama-press"
            >
              ลองดึงข่าวอีกครั้ง
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sourceLabel = NEWS_SOURCE_LABELS[current.source];
  const fallbackUrl = SOCIAL_LINKS[current.source].facebook;
  const targetUrl = safeExternalNewsUrl(current.url, fallbackUrl);

  return (
    <div className="space-y-2.5">
      <div className="h-9 flex items-center justify-between gap-2 px-1">
        <h2 className="text-[18px] font-bold text-[#1e293b] leading-none">{title}</h2>
        {items.length > 1 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDirection('prev');
                setIndex((prev) => (prev - 1 + items.length) % items.length);
              }}
              aria-label="ข่าวก่อนหน้า"
              className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-md shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_20px_-3px_rgba(15,23,42,0.08)] text-[#334155] flex items-center justify-center cursor-pointer benchama-press"
            >
              <ChevronLeft className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('next');
                setIndex((prev) => (prev + 1) % items.length);
              }}
              aria-label="ข่าวถัดไป"
              className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-md shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_20px_-3px_rgba(15,23,42,0.08)] text-[#334155] flex items-center justify-center cursor-pointer benchama-press"
            >
              <ChevronRight className="w-[18px] h-[18px]" />
            </button>
          </div>
        )}
      </div>

      <article
        className="benchama-card overflow-hidden select-none touch-pan-y"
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
        <div
          key={current.id}
          className={
            direction === 'prev'
              ? 'animate-benchama-news-prev'
              : 'animate-benchama-news-next'
          }
        >
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (didSwipeRef.current) {
                e.preventDefault();
                didSwipeRef.current = false;
              }
            }}
            className="block relative w-full h-[185px] sm:h-[215px] md:h-[235px] lg:h-[250px] bg-gradient-to-br from-[#e0efff] to-[#f8fafc] overflow-hidden"
          >
            {current.imageUrl ? (
              <NewsImage
                src={current.imageUrl}
                alt={current.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#93c5fd]">
                <Newspaper className="w-12 h-12" />
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none" />
            <div className="absolute top-3 left-3 flex items-center gap-1.5">
              <span className="px-3 py-1 rounded-full bg-white/85 backdrop-blur-md text-[11.5px] font-bold text-[var(--app-accent)] shadow-xs">
                แนะนำข่าวสาร · {sourceLabel}
              </span>
            </div>
            <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/45 text-white text-[11px] font-semibold tabular-nums">
              {currentIdx + 1}/{items.length}
            </div>
            <p className="absolute bottom-3 left-3.5 right-3.5 text-white text-[16px] sm:text-[17.5px] font-bold leading-snug line-clamp-2 drop-shadow-xs">
              {current.title}
            </p>
          </a>

          <div className="p-4 space-y-3">
            <p className="text-[13.5px] text-[#475569] leading-relaxed line-clamp-2">
              {current.summary}
            </p>

            <div className="flex items-center gap-2">
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="benchama-primary-btn h-10 px-4 text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>เปิดโพสต์ต้นทาง</span>
                <ExternalLink className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setDetailItem(current)}
                aria-label="ดูรายละเอียดข่าว"
                className="w-10 h-10 rounded-full bg-[#f1f5f9] hover:bg-[#e8eff7] text-[#475569] shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center justify-center cursor-pointer benchama-press shrink-0"
              >
                <AlertCircle className="w-4.5 h-4.5" />
              </button>
              {onOpenSource && (
                <button
                  type="button"
                  onClick={() => onOpenSource(current.source)}
                  className="h-10 px-4 rounded-full bg-[#eef5ff] hover:bg-[#e1eeff] text-[var(--app-accent)] shadow-[0_1px_3px_rgba(20,119,255,0.06)] text-[13.5px] font-bold cursor-pointer shrink-0 benchama-press"
                >
                  ดูทั้งหมด
                </button>
              )}
            </div>

            {items.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {items.map((it, dotIdx) => (
                  <button
                    key={it.id}
                    type="button"
                    aria-label={`ไปที่ข่าวที่ ${dotIdx + 1}`}
                    onClick={() => setIndex(dotIdx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      dotIdx === currentIdx
                        ? 'w-5 bg-[var(--app-accent)]'
                        : 'w-1.5 bg-[#cbd5e1]'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </article>

      {detailItem && (
        <ViewportPortal lockScroll>
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => setDetailItem(null)}
            className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-[3px] flex items-center justify-center p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="benchama-card w-full max-w-[420px] p-5 space-y-3 max-h-[85dvh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[16.5px] font-bold text-[#1e293b] leading-snug">
                  {detailItem.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setDetailItem(null)}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>
              {detailItem.imageUrl && (
                <NewsImage
                  src={detailItem.imageUrl}
                  alt={detailItem.title}
                  className="w-full max-h-[320px] rounded-2xl object-cover bg-slate-100"
                />
              )}
              {!detailItem.isPhotoOnly && (
                <p className="text-[12px] text-[#64748b]">
                  เผยแพร่เมื่อ {formatThaiDateTimeShort(detailItem.dateIso)}
                </p>
              )}
              <p className="text-[14px] text-[#334155] leading-relaxed whitespace-pre-line">
                {detailItem.summary}
              </p>
              <a
                href={safeExternalNewsUrl(
                  detailItem.url,
                  SOCIAL_LINKS[detailItem.source].facebook
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="benchama-primary-btn w-full h-10 text-[13.5px] font-bold flex items-center justify-center gap-1.5"
              >
                <span>เปิดดูโพสต์ต้นทางบน Facebook</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </ViewportPortal>
      )}
    </div>
  );
}

export function HomeNewsSection({
  onOpenSource,
}: {
  onOpenSource: (source: NewsSource) => void;
}) {
  return (
    <section className="space-y-3">
      <FeaturedNewsPreviewCard onOpenSource={onOpenSource} />

      <div className="benchama-edge-fade-x-mobile -mx-5 sm:-mx-6 md:mx-0 px-5 sm:px-6 md:px-0 pt-2 pb-4 -mt-1 -mb-2 md:p-0 md:m-0 overflow-x-auto md:overflow-visible benchama-no-scrollbar">
        <div className="flex md:grid md:grid-cols-3 items-stretch gap-2.5 min-w-max md:min-w-0">
          <button
            type="button"
            onClick={() => onOpenSource('pr')}
            className="benchama-pill-card px-4 md:px-3.5 py-3 text-left hover:bg-[#f8fbff] benchama-press cursor-pointer flex items-center gap-2.5 shrink-0 min-w-0"
          >
            <span className="w-9 h-9 rounded-full bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
              <Newspaper className="w-4.5 h-4.5" />
            </span>
            <span className="text-[13.5px] font-bold text-[#1e293b] leading-tight whitespace-nowrap md:truncate">
              ข่าวประชาสัมพันธ์
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSource('school')}
            className="benchama-pill-card px-4 md:px-3.5 py-3 text-left hover:bg-[#f8fbff] benchama-press cursor-pointer flex items-center gap-2.5 shrink-0 min-w-0"
          >
            <span className="w-9 h-9 rounded-full bg-[#fef9c3] text-[#b45309] flex items-center justify-center shrink-0">
              <Newspaper className="w-4.5 h-4.5" />
            </span>
            <span className="text-[13.5px] font-bold text-[#1e293b] leading-tight whitespace-nowrap md:truncate">
              ข่าวสารเบญจม
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSource('council')}
            className="benchama-pill-card px-4 md:px-3.5 py-3 text-left hover:bg-[#f8fbff] benchama-press cursor-pointer flex items-center gap-2.5 shrink-0 min-w-0"
          >
            <span className="w-9 h-9 rounded-full bg-[#eef5ff] text-[var(--app-accent)] flex items-center justify-center shrink-0">
              <Newspaper className="w-4.5 h-4.5" />
            </span>
            <span className="text-[13.5px] font-bold text-[#1e293b] leading-tight whitespace-nowrap md:truncate">
              ข่าวสารจากสภานักเรียน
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

  const title = NEWS_SOURCE_TITLES[source];
  const fallbackFbUrl = SOCIAL_LINKS[source].facebook;
  const officialFbUrl = safeExternalNewsUrl(meta?.canonicalUrl || meta?.shareUrl, fallbackFbUrl);

  return (
    <ViewportPortal lockScroll>
      <div className="fixed inset-0 z-[95] benchama-backdrop flex flex-col animate-benchama-slide-right">
        <header
          className="px-4 sm:px-6 pb-3 shrink-0"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="max-w-[700px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="ย้อนกลับ"
              className="w-11 h-11 rounded-full bg-white/85 backdrop-blur-md shadow-[0_6px_18px_rgba(15,23,42,0.1)] flex items-center justify-center text-[#1e293b] cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center min-w-0">
              <h1 className="text-[18px] font-bold text-[#1e293b] truncate">{title}</h1>
              <p className="text-[11.5px] text-[#5f7690]">
                {meta?.mode === 'graph'
                  ? 'โพสต์ล่าสุดจากเพจ Facebook'
                  : 'ภาพอัปเดตล่าสุดจากเพจ Facebook'}
              </p>
            </div>
            {source === 'council' ? (
              <button
                type="button"
                onClick={() => setShowSocialPicker(true)}
                className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] text-white text-[12.5px] font-bold shrink-0 cursor-pointer"
              >
                ดูทั้งหมด
              </button>
            ) : (
              <a
                href={officialFbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-full bg-[var(--app-accent)] text-white text-[12.5px] font-bold shrink-0 flex items-center"
              >
                ดูทั้งหมด
              </a>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-20 pt-3 benchama-edge-fade-y">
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

            {meta?.mode === 'public_preview' && (
              <p className="px-2 text-[12px] text-[#64748b] leading-relaxed">
                Facebook แสดงเฉพาะภาพอัปเดตล่าสุดเมื่อดึงข้อมูลโดยไม่เข้าสู่ระบบ แตะที่แต่ละรายการเพื่อเปิดดูโพสต์ฉบับเต็มบนเพจ Facebook
              </p>
            )}

            {loading && allItems.length === 0 ? (
              <div className="min-h-[42vh] flex flex-col items-center justify-center text-center text-[#64748b]">
                <Newspaper className="w-9 h-9 mb-2 text-[#94a3b8] animate-pulse" />
                <p className="text-[14.5px] font-semibold">กำลังโหลดโพสต์ล่าสุดจาก Facebook…</p>
              </div>
            ) : allItems.length === 0 ? (
              <div className="min-h-[42vh] flex flex-col items-center justify-center text-center text-[#64748b] gap-3">
                <Newspaper className="w-10 h-10 text-[#94a3b8]" strokeWidth={1.6} />
                <p className="text-[15px] font-semibold">ไม่สามารถดึงโพสต์อัตโนมัติได้ในขณะนี้</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={refresh}
                    className="h-10 px-5 rounded-full bg-[#eef5ff] text-[var(--app-accent)] text-[13.5px] font-bold cursor-pointer benchama-press"
                  >
                    ลองดึงใหม่อีกครั้ง
                  </button>
                  <a
                    href={officialFbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="benchama-primary-btn h-10 px-5 text-[13.5px] font-bold inline-flex items-center gap-1.5"
                  >
                    <span>เปิดเพจ Facebook</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>
            ) : (
              <>
                {items.map((item) => (
                  <article key={item.id} className="benchama-card overflow-hidden">
                    {item.imageUrl && (
                      <a
                        href={safeExternalNewsUrl(item.url, officialFbUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                      >
                        <NewsImage
                          src={item.imageUrl}
                          alt={item.title}
                          className="w-full max-h-[380px] object-cover bg-slate-100"
                        />
                      </a>
                    )}
                    <div className="p-4 sm:p-5 space-y-2">
                      {!item.isPhotoOnly && (
                        <p className="text-[11.5px] font-medium text-[#64748b]">
                          {formatThaiDateTimeShort(item.dateIso)}
                        </p>
                      )}
                      <h3 className="text-[15.5px] font-bold text-[#1e293b] leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-[13.5px] text-[#475569] leading-relaxed whitespace-pre-line">
                        {item.summary}
                      </p>
                      <div className="pt-1">
                        <a
                          href={safeExternalNewsUrl(item.url, officialFbUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--app-accent)]"
                        >
                          <span>เปิดดูโพสต์บน Facebook</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </article>
                ))}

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
                      className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--app-accent)]"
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
