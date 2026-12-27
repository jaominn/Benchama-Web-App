import { useEffect, useRef } from 'react';
import { BenchamaHeader } from './BenchamaHeader';

interface WelcomeSplashProps {
  onComplete: () => void;
  /** Real loading progress ratio from 0 to 1 */
  progress: number;
  /** Set true as soon as real data finishes loading */
  ready: boolean;
  /** Safety timeout so offline devices never stay stuck indefinitely */
  maxWaitMs?: number;
}

export function WelcomeSplash({
  onComplete,
  progress,
  ready,
  maxWaitMs = 4500,
}: WelcomeSplashProps) {
  const completedRef = useRef(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    if (!ready) return;
    // Brief smooth beat so the bar visually reaches 100% before revealing the app
    const timer = window.setTimeout(finish, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    const cap = window.setTimeout(finish, maxWaitMs);
    return () => window.clearTimeout(cap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxWaitMs]);

  const clamped = Math.max(0.08, Math.min(1, ready ? 1 : progress));

  return (
    <main
      className="benchama-backdrop min-h-dvh w-full flex flex-col items-center justify-center px-6 relative overflow-hidden"
      aria-live="polite"
      aria-label="Welcome to Benchamarachuthit Chanthaburi"
    >
      <div className="animate-benchama-welcome -mt-8">
        <BenchamaHeader size="splash" />
      </div>

      {/* Real-progress loading hairline */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-36 h-[3.5px] rounded-full bg-[#1477ff]/15 overflow-hidden"
        style={{ bottom: 'max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))' }}
      >
        <div
          className="h-full bg-[#1477ff]/80 rounded-full transition-[width] duration-300 ease-out"
          style={{ width: `${Math.round(clamped * 100)}%` }}
        />
      </div>
    </main>
  );
}
