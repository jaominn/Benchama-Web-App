import { useEffect } from 'react';
import { BenchamaHeader } from './BenchamaHeader';

interface WelcomeSplashProps {
  onComplete: () => void;
  durationMs?: number;
}

export function WelcomeSplash({ onComplete, durationMs = 3000 }: WelcomeSplashProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [onComplete, durationMs]);

  return (
    <main
      className="benchama-backdrop min-h-dvh w-full flex flex-col items-center justify-center px-6 relative overflow-hidden"
      aria-live="polite"
      aria-label="Welcome to Benchamarachuthit"
    >
      <div className="animate-benchama-welcome -mt-8">
        <BenchamaHeader size="splash" />
      </div>

      {/* Subtle 3-second progress hairline */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-32 h-[3px] rounded-full bg-[#1477ff]/15 overflow-hidden"
        style={{ bottom: 'max(2.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))' }}
      >
        <div className="h-full w-full bg-[#1477ff]/70 rounded-full animate-benchama-progress" />
      </div>
    </main>
  );
}
