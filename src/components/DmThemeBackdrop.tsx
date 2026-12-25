import type { DmThemeAnimationKey } from '../lib/benchamaDm';

const SNOWFLAKES = [
  { left: '4%', size: 8, delay: '0s', dur: '9s', drift: '14px', opacity: 0.9 },
  { left: '11%', size: 5, delay: '-2.5s', dur: '11s', drift: '-10px', opacity: 0.72 },
  { left: '18%', size: 10, delay: '-5s', dur: '10s', drift: '18px', opacity: 0.85 },
  { left: '26%', size: 6, delay: '-1.2s', dur: '12.5s', drift: '-12px', opacity: 0.75 },
  { left: '34%', size: 7, delay: '-6.5s', dur: '8.8s', drift: '12px', opacity: 0.82 },
  { left: '42%', size: 4, delay: '-3.1s', dur: '13s', drift: '-8px', opacity: 0.65 },
  { left: '49%', size: 9, delay: '-7.2s', dur: '9.6s', drift: '16px', opacity: 0.88 },
  { left: '57%', size: 6, delay: '-0.8s', dur: '11.4s', drift: '-14px', opacity: 0.78 },
  { left: '64%', size: 11, delay: '-4.4s', dur: '10.6s', drift: '15px', opacity: 0.84 },
  { left: '72%', size: 5, delay: '-6s', dur: '12s', drift: '-10px', opacity: 0.68 },
  { left: '79%', size: 8, delay: '-2s', dur: '9.2s', drift: '12px', opacity: 0.85 },
  { left: '86%', size: 6, delay: '-5.5s', dur: '11.8s', drift: '-16px', opacity: 0.76 },
  { left: '93%', size: 9, delay: '-3.7s', dur: '10.2s', drift: '10px', opacity: 0.88 },
  { left: '23%', size: 4, delay: '-8.1s', dur: '13.4s', drift: '9px', opacity: 0.6 },
  { left: '53%', size: 5, delay: '-4.8s', dur: '12.2s', drift: '-11px', opacity: 0.68 },
  { left: '76%', size: 4, delay: '-7.7s', dur: '13.8s', drift: '8px', opacity: 0.62 },
];

const STARS = [
  { left: '8%', top: '12%', size: 3, delay: '0s', dur: '2.6s' },
  { left: '19%', top: '26%', size: 2, delay: '-1.1s', dur: '3.4s' },
  { left: '31%', top: '9%', size: 3.5, delay: '-0.4s', dur: '2.9s' },
  { left: '44%', top: '22%', size: 2.5, delay: '-2.2s', dur: '3.8s' },
  { left: '58%', top: '14%', size: 3, delay: '-0.8s', dur: '2.5s' },
  { left: '71%', top: '8%', size: 2.5, delay: '-1.7s', dur: '3.2s' },
  { left: '84%', top: '19%', size: 3.5, delay: '-2.6s', dur: '3.1s' },
  { left: '92%', top: '31%', size: 2, delay: '-0.3s', dur: '2.7s' },
  { left: '14%', top: '44%', size: 2.5, delay: '-1.9s', dur: '3.6s' },
  { left: '39%', top: '48%', size: 2, delay: '-0.6s', dur: '3.0s' },
  { left: '66%', top: '38%', size: 3, delay: '-2.1s', dur: '2.8s' },
  { left: '81%', top: '54%', size: 2.5, delay: '-1.4s', dur: '3.5s' },
  { left: '25%', top: '68%', size: 3, delay: '-0.9s', dur: '3.2s' },
  { left: '52%', top: '74%', size: 2, delay: '-2.4s', dur: '2.9s' },
  { left: '74%', top: '79%', size: 3.5, delay: '-1.2s', dur: '3.3s' },
  { left: '12%', top: '84%', size: 2.5, delay: '-0.5s', dur: '2.6s' },
];

const SAKURA_PETALS = [
  { left: '6%', size: 12, delay: '0s', dur: '10s' },
  { left: '18%', size: 9, delay: '-3.2s', dur: '12s' },
  { left: '31%', size: 14, delay: '-6s', dur: '9.5s' },
  { left: '46%', size: 10, delay: '-1.5s', dur: '11.2s' },
  { left: '60%', size: 13, delay: '-4.8s', dur: '10.6s' },
  { left: '74%', size: 9, delay: '-7.4s', dur: '12.6s' },
  { left: '87%', size: 11, delay: '-2.4s', dur: '9.8s' },
  { left: '53%', size: 8, delay: '-8.2s', dur: '13.2s' },
];

const BUBBLES = [
  { left: '8%', size: 26, delay: '0s', dur: '13s' },
  { left: '22%', size: 16, delay: '-4s', dur: '11s' },
  { left: '37%', size: 34, delay: '-7.5s', dur: '15s' },
  { left: '54%', size: 20, delay: '-2s', dur: '12s' },
  { left: '69%', size: 28, delay: '-6.2s', dur: '14s' },
  { left: '83%', size: 18, delay: '-3.4s', dur: '10.5s' },
  { left: '92%', size: 24, delay: '-9s', dur: '13.5s' },
];

export function DmThemeBackdrop({
  animationKey,
  compact = false,
}: {
  animationKey?: DmThemeAnimationKey;
  compact?: boolean;
}) {
  if (!animationKey) return null;

  if (animationKey === 'christmas') {
    const flakes = compact ? SNOWFLAKES.slice(0, 8) : SNOWFLAKES;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {/* Warm festive glow garland dots at top */}
        {!compact && (
          <div className="absolute inset-x-0 top-0 h-28 flex items-start justify-around px-4 pt-3 opacity-85">
            {['#fde047', '#fb7185', '#4ade80', '#fef08a', '#f87171', '#86efac', '#fde047'].map(
              (c, i) => (
                <span
                  key={i}
                  className="dm-twinkle rounded-full"
                  style={{
                    width: i % 2 === 0 ? 7 : 5,
                    height: i % 2 === 0 ? 7 : 5,
                    background: c,
                    boxShadow: `0 0 12px 3px ${c}`,
                    animationDelay: `${-i * 0.45}s`,
                    animationDuration: `${2.4 + (i % 3) * 0.6}s`,
                    marginTop: i % 2 === 0 ? 0 : 12,
                  }}
                />
              )
            )}
          </div>
        )}
        {/* Soft glowing pine hills at bottom */}
        {!compact && (
          <div
            className="absolute inset-x-0 bottom-0 h-36 opacity-45"
            style={{
              background:
                'radial-gradient(65% 100% at 15% 100%, rgba(22,163,74,0.65) 0%, transparent 72%), radial-gradient(65% 100% at 85% 100%, rgba(185,28,28,0.55) 0%, transparent 72%)',
            }}
          />
        )}
        {/* Falling snowflakes */}
        {flakes.map((f, i) => (
          <span
            key={i}
            className="dm-snow-flake absolute -top-4 rounded-full bg-white"
            style={{
              left: f.left,
              width: compact ? Math.max(2.5, f.size * 0.5) : f.size,
              height: compact ? Math.max(2.5, f.size * 0.5) : f.size,
              opacity: f.opacity,
              boxShadow: '0 0 8px rgba(255,255,255,0.85)',
              animationDelay: f.delay,
              animationDuration: f.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (animationKey === 'aurora') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        <div
          className="dm-aurora-wave absolute -inset-[25%] opacity-70"
          style={{
            background:
              'radial-gradient(ellipse 55% 42% at 28% 35%, rgba(45,212,191,0.55) 0%, transparent 70%), radial-gradient(ellipse 50% 38% at 72% 48%, rgba(129,140,248,0.52) 0%, transparent 70%), radial-gradient(ellipse 46% 35% at 50% 72%, rgba(56,189,248,0.42) 0%, transparent 70%)',
            filter: compact ? 'blur(14px)' : 'blur(42px)',
          }}
        />
        <div
          className="dm-aurora-wave-alt absolute -inset-[25%] opacity-55"
          style={{
            background:
              'radial-gradient(ellipse 48% 34% at 62% 28%, rgba(167,139,250,0.48) 0%, transparent 70%), radial-gradient(ellipse 44% 36% at 32% 76%, rgba(52,211,153,0.45) 0%, transparent 70%)',
            filter: compact ? 'blur(14px)' : 'blur(48px)',
          }}
        />
      </div>
    );
  }

  if (animationKey === 'starry') {
    const stars = compact ? STARS.slice(0, 7) : STARS;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {stars.map((s, i) => (
          <span
            key={i}
            className="dm-twinkle absolute rounded-full bg-white"
            style={{
              left: s.left,
              top: s.top,
              width: compact ? Math.max(1.8, s.size * 0.7) : s.size,
              height: compact ? Math.max(1.8, s.size * 0.7) : s.size,
              boxShadow: '0 0 8px 1px rgba(224,231,255,0.85)',
              animationDelay: s.delay,
              animationDuration: s.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (animationKey === 'sakura') {
    const petals = compact ? SAKURA_PETALS.slice(0, 5) : SAKURA_PETALS;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {petals.map((p, i) => (
          <span
            key={i}
            className="dm-sakura-petal absolute -top-6 rounded-tl-full rounded-br-full"
            style={{
              left: p.left,
              width: compact ? Math.max(5, p.size * 0.55) : p.size,
              height: compact ? Math.max(3.5, p.size * 0.4) : p.size * 0.7,
              background:
                i % 2 === 0
                  ? 'linear-gradient(135deg, #fbcfe8 0%, #f472b6 100%)'
                  : 'linear-gradient(135deg, #ffffff 0%, #f9a8d4 100%)',
              opacity: 0.8,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (animationKey === 'grid') {
    return (
      <div
        aria-hidden="true"
        className="dm-grid-pan pointer-events-none absolute inset-0 z-0 opacity-65"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(14,165,233,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(99,102,241,0.14) 1px, transparent 1px)',
          backgroundSize: compact ? '14px 14px' : '38px 38px',
        }}
      />
    );
  }

  if (animationKey === 'bubbles') {
    const bubbles = compact ? BUBBLES.slice(0, 4) : BUBBLES;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {bubbles.map((b, i) => (
          <span
            key={i}
            className="dm-bubble-rise absolute -bottom-10 rounded-full"
            style={{
              left: b.left,
              width: compact ? Math.max(8, b.size * 0.45) : b.size,
              height: compact ? Math.max(8, b.size * 0.45) : b.size,
              background:
                'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.85), rgba(186,230,253,0.22) 68%, rgba(14,165,233,0.26))',
              border: '1px solid rgba(255,255,255,0.65)',
              animationDelay: b.delay,
              animationDuration: b.dur,
            }}
          />
        ))}
      </div>
    );
  }

  return null;
}
