import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const BAR_COUNT = 30;

function formatClipTime(sec: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function generateWaveformBars(seedKey: string, count = BAR_COUNT): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    hash ^= i * 31 + 17;
    hash = Math.imul(hash, 16777619);
    const raw = ((hash >>> 0) % 1000) / 1000;
    // Create natural speech envelope with a couple of quiet pauses
    const wave = Math.sin((i / count) * Math.PI * 2.2) * 0.25 + 0.75;
    const height = i === Math.floor(count * 0.36) && raw < 0.45
      ? 0.16
      : 0.22 + raw * 0.78 * wave;
    bars.push(Math.min(1, Math.max(0.16, height)));
  }
  return bars;
}

interface DmWaveformAudioPlayerProps {
  src: string;
  durationSec: number;
  seedKey: string;
  isMine: boolean;
}

export function DmWaveformAudioPlayer({
  src,
  durationSec,
  seedKey,
  isMine,
}: DmWaveformAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [actualDuration, setActualDuration] = useState(
    durationSec > 0 ? durationSec : 0
  );

  const bars = useMemo(
    () => generateWaveformBars(`${seedKey}_${Math.round(durationSec)}`),
    [durationSec, seedKey]
  );

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setActualDuration(durationSec > 0 ? durationSec : 0);
  }, [src, durationSec]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime || 0);
    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setActualDuration(audio.duration);
      }
    };
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  };

  const handleSeek = (barIndex: number) => {
    const audio = audioRef.current;
    if (!audio || actualDuration <= 0) return;
    const target = ((barIndex + 0.5) / bars.length) * actualDuration;
    audio.currentTime = target;
    setCurrentTime(target);
  };

  const progress =
    actualDuration > 0 ? Math.min(1, Math.max(0, currentTime / actualDuration)) : 0;
  const activeCount = playing || currentTime > 0 ? Math.ceil(progress * bars.length) : bars.length;

  const displayTime =
    playing || currentTime > 0 ? currentTime : actualDuration || durationSec;

  return (
    <div className="flex items-center gap-2.5 min-w-[208px] max-w-[258px] py-0.5 select-none">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'หยุดเล่นคลิปเสียง' : 'เล่นคลิปเสียง'}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition cursor-pointer ${
          isMine
            ? 'text-white hover:bg-white/15'
            : 'text-[#111827] hover:bg-black/5'
        }`}
      >
        {playing ? (
          <Pause className="w-5 h-5" fill="currentColor" strokeWidth={1.6} />
        ) : (
          <Play className="w-5 h-5 translate-x-[1px]" fill="currentColor" strokeWidth={1.6} />
        )}
      </button>

      <div
        className="flex-1 flex items-center justify-between gap-[2.5px] h-7 cursor-pointer"
        role="slider"
        aria-label="ตำแหน่งคลิปเสียง"
        aria-valuemin={0}
        aria-valuemax={Math.round(actualDuration || durationSec)}
        aria-valuenow={Math.round(currentTime)}
      >
        {bars.map((h, i) => {
          const isFilled = i < activeCount;
          const px = Math.round(5 + h * 21);
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              onClick={() => handleSeek(i)}
              className="flex-1 h-full flex items-center justify-center cursor-pointer"
            >
              <span
                className="block w-[2.6px] rounded-full transition-opacity duration-150"
                style={{
                  height: `${px}px`,
                  backgroundColor: isMine ? '#ffffff' : '#0f172a',
                  opacity:
                    playing || currentTime > 0
                      ? isFilled
                        ? 1
                        : 0.3
                      : 0.92,
                }}
              />
            </button>
          );
        })}
      </div>

      <span
        className={`text-[12.5px] font-medium tabular-nums shrink-0 pl-0.5 ${
          isMine ? 'text-white/90' : 'text-[#334155]'
        }`}
      >
        {formatClipTime(displayTime)}
      </span>
    </div>
  );
}
