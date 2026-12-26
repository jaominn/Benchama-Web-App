/**
 * Custom event helper to adjust the GPU-composited scrollport fade mask
 * on `<main data-app-scroll="true">` (e.g. when a sub-bar sticks under a header
 * or when a full-screen DM chat thread is open).
 */
export const SCROLL_MASK_EVENT = 'benchama:scroll-mask';

export interface ScrollMaskDetail {
  /** Mask fade-start offset (excluding safe-area-inset-top), e.g. '4.4rem', or null to reset. */
  start: string | null;
  /** Mask fade-end offset (excluding safe-area-inset-top), e.g. '5.8rem', or null to reset. */
  end: string | null;
  /** Disable masking completely (e.g. inside active full-screen chat threads). */
  disabled?: boolean;
}

export function setScrollMaskOverride(detail: ScrollMaskDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ScrollMaskDetail>(SCROLL_MASK_EVENT, { detail }));
}

interface FixedHeaderFadeScrimProps {
  /** Kept for compatibility; actual fade-out is handled by the scrollport CSS mask-image. */
  height?: string;
}

export function FixedHeaderFadeScrim(_props: FixedHeaderFadeScrimProps) {
  return null;
}
