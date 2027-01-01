import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface SpringTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SpringSegmentedTabsProps<T extends string> {
  items: readonly SpringTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  layout?: 'grid' | 'scroll';
  tone?: 'surface' | 'soft' | 'solid';
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Standard unified segmented tab control across BenchamaID.
 * Consistent frosted pill track with spring-animated active pill indicator.
 */
export function SpringSegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  layout = 'grid',
  size = 'md',
  className = '',
}: SpringSegmentedTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
    animate: boolean;
  }>({
    left: 0,
    width: 0,
    ready: false,
    animate: false,
  });
  const [scrollFade, setScrollFade] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });
  const hasInitializedRef = useRef(false);

  const updateScrollFade = useCallback(() => {
    if (layout !== 'scroll') return;
    const el = containerRef.current;
    if (!el) return;
    const nextLeft = el.scrollLeft > 4;
    const nextRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setScrollFade((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight }
    );
  }, [layout]);

  const measure = useCallback(
    (forceInstant = false) => {
      const activeBtn = btnRefs.current.get(value);
      const container = containerRef.current;
      if (!activeBtn || !container) return;
      const shouldAnimate = hasInitializedRef.current && !forceInstant;
      setIndicator({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
        ready: true,
        animate: shouldAnimate,
      });
      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
      }
      if (layout === 'scroll') {
        const targetLeft = Math.max(
          0,
          activeBtn.offsetLeft - (container.clientWidth - activeBtn.offsetWidth) / 2
        );
        container.scrollTo({
          left: targetLeft,
          behavior: shouldAnimate ? 'smooth' : 'auto',
        });
        updateScrollFade();
      }
    },
    [value, layout, updateScrollFade]
  );

  useLayoutEffect(() => {
    measure();
  }, [measure, items.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measure(true);
      updateScrollFade();
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure, updateScrollFade]);

  const isSmall = size === 'sm';
  const paddingCls = isSmall ? 'p-1' : 'p-1.5';
  const pillInsetCls = isSmall ? 'top-1 bottom-1' : 'top-1.5 bottom-1.5';
  const heightCls = isSmall ? 'h-[36px] text-[13.5px]' : 'h-[42px] text-[15px]';

  const renderButtons = () =>
    items.map((item) => {
      const active = item.id === value;
      const hasExplicitCount =
        typeof item.count === 'number' && !item.label.includes(`(${item.count})`);

      return (
        <button
          key={item.id}
          ref={(el) => {
            btnRefs.current.set(item.id, el);
          }}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(item.id)}
          className={`relative z-10 ${heightCls} ${
            layout === 'scroll' ? 'px-4 shrink-0' : 'px-2 truncate'
          } rounded-full font-semibold transition-colors duration-150 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] ${
            active
              ? 'text-white'
              : 'text-[#313538] hover:text-[var(--app-accent)]'
          }`}
        >
          <span className={layout === 'grid' ? 'truncate' : ''}>{item.label}</span>
          {hasExplicitCount && (
            <span className="tabular-nums font-semibold">({item.count})</span>
          )}
        </button>
      );
    });

  if (layout === 'scroll') {
    const maskGradient =
      scrollFade.left && scrollFade.right
        ? 'linear-gradient(to right, transparent 0px, rgba(0,0,0,0.45) 10px, #000 24px, #000 calc(100% - 24px), rgba(0,0,0,0.45) calc(100% - 10px), transparent 100%)'
        : scrollFade.right
        ? 'linear-gradient(to right, #000 0px, #000 calc(100% - 24px), rgba(0,0,0,0.45) calc(100% - 10px), transparent 100%)'
        : scrollFade.left
        ? 'linear-gradient(to right, transparent 0px, rgba(0,0,0,0.45) 10px, #000 24px, #000 100%)'
        : undefined;

    return (
      <div
        className={`relative ${paddingCls} rounded-full select-none bg-[#e5ebf1]/95 backdrop-blur-md shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(34,102,184,0.09)] overflow-hidden ${className}`}
      >
        <div
          ref={containerRef}
          role="tablist"
          aria-label={ariaLabel}
          onScroll={updateScrollFade}
          className="relative flex flex-nowrap overflow-x-auto overscroll-x-contain benchama-no-scrollbar gap-1 rounded-full"
          style={
            maskGradient
              ? {
                  WebkitMaskImage: maskGradient,
                  maskImage: maskGradient,
                }
              : undefined
          }
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] ${
              indicator.animate ? 'benchama-spring-pill' : ''
            }`}
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`,
              opacity: indicator.ready ? 1 : 0,
            }}
          />
          {renderButtons()}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative ${paddingCls} rounded-full select-none bg-[#e5ebf1]/95 backdrop-blur-md shadow-[0_2px_6px_rgba(15,23,42,0.04),0_8px_22px_-3px_rgba(34,102,184,0.09)] grid ${className}`}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute ${pillInsetCls} left-0 rounded-full bg-[var(--app-accent-soft)] shadow-[0_3px_10px_var(--app-accent-shadow)] ${
          indicator.animate ? 'benchama-spring-pill' : ''
        }`}
        style={{
          width: `${indicator.width}px`,
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          opacity: indicator.ready ? 1 : 0,
        }}
      />
      {renderButtons()}
    </div>
  );
}
