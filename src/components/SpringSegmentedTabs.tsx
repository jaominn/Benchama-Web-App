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
  tone?: 'solid' | 'soft' | 'surface';
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Reusable spring-animated horizontal segmented tabs with a sliding GPU pill indicator.
 * Supports both equal-width grids and horizontally scrollable pill strips with exact measurement.
 */
export function SpringSegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  layout = 'grid',
  tone = 'solid',
  size = 'sm',
  className = '',
}: SpringSegmentedTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const measure = useCallback(() => {
    const activeBtn = btnRefs.current.get(value);
    const container = containerRef.current;
    if (!activeBtn || !container) return;
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
      ready: true,
    });
    if (layout === 'scroll') {
      const targetLeft = Math.max(
        0,
        activeBtn.offsetLeft - (container.clientWidth - activeBtn.offsetWidth) / 2
      );
      container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [value, layout]);

  useLayoutEffect(() => {
    measure();
  }, [measure, items.length]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measure]);

  const heightCls = size === 'md' ? 'h-[42px] text-[14.5px]' : 'h-9 text-[13px]';
  const trackCls =
    tone === 'surface'
      ? 'bg-[#e5ebf1]/95 backdrop-blur-md shadow-[0_8px_24px_rgba(34,102,184,0.09),0_2px_8px_rgba(15,23,42,0.04)]'
      : 'bg-white/90 backdrop-blur-md shadow-[0_4px_16px_rgba(15,23,42,0.06)]';
  const pillCls =
    tone === 'soft'
      ? 'bg-[var(--app-accent-soft)] shadow-[0_4px_12px_var(--app-accent-shadow)]'
      : 'bg-[var(--app-accent)] shadow-[0_4px_12px_var(--app-accent-shadow)]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative p-1 rounded-full select-none ${trackCls} ${
        layout === 'grid'
          ? 'grid'
          : 'flex flex-nowrap overflow-x-auto benchama-no-scrollbar gap-1'
      } ${className}`}
      style={
        layout === 'grid'
          ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }
          : undefined
      }
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-1 bottom-1 left-0 rounded-full ${pillCls} benchama-spring-pill`}
        style={{
          width: `${indicator.width}px`,
          transform: `translate3d(${indicator.left}px, 0, 0)`,
          opacity: indicator.ready ? 1 : 0,
        }}
      />
      {items.map((item) => {
        const active = item.id === value;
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
            } rounded-full font-bold transition-colors duration-200 cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.96] ${
              active
                ? 'text-white'
                : 'text-[#52657c] hover:text-[var(--app-accent)]'
            }`}
          >
            <span className={layout === 'grid' ? 'truncate' : ''}>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-white/22 text-white' : 'bg-[#eef2f6] text-[#64748b]'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
