import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowDown, Loader2 } from './AppIcons';
import { ViewportPortal } from './ViewportPortal';

interface PullToRefreshProps {
  onRefresh: () => void | Promise<void>;
  children: ReactNode;
  className?: string;
}

const START_THRESHOLD_PX = 6;
const TRIGGER_PULL_PX = 52;
const MAX_PULL_PX = 104;
const DAMPING = 0.56;
const MIN_REFRESH_MS = 550;

function getScrollTop(): number {
  const scroller = document.querySelector<HTMLElement>('[data-app-scroll="true"]');
  return Math.max(
    scroller?.scrollTop || 0,
    window.scrollY || 0,
    document.documentElement.scrollTop || 0,
    document.body.scrollTop || 0
  );
}

function isBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (
    target.closest(
      '[data-share-screen="true"], [role="dialog"], [aria-modal="true"], input, textarea, select, .student-id-stage'
    )
  ) {
    return true;
  }
  // Respect nested scrollable containers that aren't scrolled to top
  let node: HTMLElement | null = target as HTMLElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight &&
      node.scrollTop > 3
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function PullToRefresh({
  onRefresh,
  children,
  className = '',
}: PullToRefreshProps) {
  const startYRef = useRef(0);
  const startXRef = useRef(0);
  const activeRef = useRef(false);
  const engagedRef = useRef(false);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);

  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    let rafId: number | null = null;
    let pendingPull: number | null = null;

    const flushPull = () => {
      rafId = null;
      if (pendingPull !== null) {
        const value = Math.round(pendingPull * 10) / 10;
        pendingPull = null;
        setPullPx(value);
      }
    };

    const schedulePull = (next: number) => {
      pendingPull = next;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushPull);
      }
    };

    const cancelPendingPull = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      pendingPull = null;
    };

    const triggerRefresh = async () => {
      cancelPendingPull();
      setRefreshing(true);
      setPullPx(58);
      const started = Date.now();
      try {
        await Promise.resolve(onRefreshRef.current());
      } finally {
        const elapsed = Date.now() - started;
        const remain = Math.max(0, MIN_REFRESH_MS - elapsed);
        if (remain > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, remain));
        }
        setRefreshing(false);
        pullRef.current = 0;
        setPullPx(0);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (getScrollTop() > 4) return;
      if (isBlockedTarget(e.target)) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      activeRef.current = true;
      engagedRef.current = false;
      pullRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!activeRef.current || refreshingRef.current) return;
      if (e.touches.length !== 1) return;

      const dy = e.touches[0].clientY - startYRef.current;
      const dx = e.touches[0].clientX - startXRef.current;

      if (!engagedRef.current) {
        if (dy < -4 || getScrollTop() > 4) {
          activeRef.current = false;
          return;
        }
        if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 14) {
          activeRef.current = false;
          return;
        }
        if (dy >= START_THRESHOLD_PX) {
          engagedRef.current = true;
        } else {
          return;
        }
      }

      if (dy <= 0) {
        pullRef.current = 0;
        schedulePull(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      const nextPull = Math.min(MAX_PULL_PX, (dy - START_THRESHOLD_PX) * DAMPING);
      pullRef.current = nextPull;
      schedulePull(nextPull);
    };

    const handleTouchEnd = () => {
      if (!activeRef.current) return;
      const shouldRefresh = engagedRef.current && pullRef.current >= TRIGGER_PULL_PX;
      activeRef.current = false;
      engagedRef.current = false;

      if (shouldRefresh && !refreshingRef.current) {
        void triggerRefresh();
      } else {
        cancelPendingPull();
        pullRef.current = 0;
        setPullPx(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      cancelPendingPull();
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);

  const progress = Math.min(1, pullPx / TRIGGER_PULL_PX);
  const ready = progress >= 1;
  const showIndicator = refreshing || pullPx > 4;
  const indicatorY = showIndicator ? Math.max(16, pullPx - 16) : -64;

  return (
    <div className={`relative w-full min-h-dvh ${className}`}>
      {/* Portaled dead-center floating pull-to-refresh popup */}
      <ViewportPortal>
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-0 z-[65] flex justify-center px-4"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <div
            className="h-10 px-4 rounded-full bg-white/95 backdrop-blur-md shadow-[0_10px_28px_rgba(34,102,184,0.18),0_2px_8px_rgba(15,23,42,0.08)] flex items-center gap-2 text-[13.5px] font-medium text-[#2b3036] whitespace-nowrap"
            style={{
              transform: `translate3d(0, ${indicatorY}px, 0)`,
              opacity: showIndicator ? Math.min(1, refreshing ? 1 : progress * 1.2) : 0,
              transition:
                pullPx > 0 && !refreshing
                  ? 'none'
                  : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms ease',
            }}
          >
            {refreshing ? (
              <>
                <Loader2 className="w-4 h-4 text-[var(--app-accent)] animate-spin shrink-0" />
                <span>กำลังรีเฟรช...</span>
              </>
            ) : (
              <>
                <ArrowDown
                  className="w-4 h-4 text-[var(--app-accent)] shrink-0 transition-transform duration-150"
                  style={{
                    transform: ready ? 'rotate(180deg)' : `rotate(${progress * 30}deg)`,
                  }}
                  strokeWidth={2.5}
                />
                <span>{ready ? 'ปล่อยเพื่อรีเฟรช' : 'เลื่อนลงเพื่อรีเฟรช'}</span>
              </>
            )}
          </div>
        </div>
      </ViewportPortal>

      {/* Content gently translates down while pulling */}
      <div
        style={{
          transform: pullPx > 0 ? `translate3d(0, ${pullPx * 0.55}px, 0)` : 'none',
          transition:
            pullPx > 0 && !refreshing
              ? 'none'
              : 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
