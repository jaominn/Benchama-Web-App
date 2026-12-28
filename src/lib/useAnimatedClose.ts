import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Triggers a smooth Instagram/iOS slide-out animation before invoking `onClose`.
 * Guards against double-taps and cleans up timers safely on unmount.
 */
export function useAnimatedClose(onClose: () => void, durationMs = 280) {
  const [isClosing, setIsClosing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const triggerClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setIsClosing(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onCloseRef.current();
    }, durationMs);
  }, [durationMs]);

  return { isClosing, triggerClose };
}
