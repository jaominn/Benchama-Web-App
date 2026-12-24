import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

let scrollLockCount = 0;
let previousBodyOverflow = '';

interface ViewportPortalProps {
  children: ReactNode;
  lockScroll?: boolean;
}

export function ViewportPortal({
  children,
  lockScroll = false,
}: ViewportPortalProps) {
  useEffect(() => {
    if (!lockScroll || typeof document === 'undefined') return;
    if (scrollLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLockCount += 1;

    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }
    };
  }, [lockScroll]);

  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
