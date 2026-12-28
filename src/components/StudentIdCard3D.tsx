import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { Star, User } from './AppIcons';
import {
  formatClassLabel,
  formatRoomSyncCode,
  isOfficialSystemAccount,
  isStarsHiddenAccount,
  type BenchamaAccount,
} from '../lib/benchamaAuth';
import {
  ATTENDANCE_META,
  formatThaiTime,
  type AttendanceRecord,
} from '../lib/benchamaData';
import {
  formatStarCount,
  useProfileStarCount,
} from '../lib/benchamaStars';
import {
  resolveCardStyle,
  resolveCardTexture,
  type CardFoilId,
  type CardStyleId,
  type CardTextureId,
} from '../lib/benchamaTheme';
import { BenchamaEmblem } from './BenchamaHeader';
import { VerifiedBadge } from './VerifiedBadge';

interface StudentIdCard3DProps {
  account: BenchamaAccount;
  todayRecord?: AttendanceRecord | null;
  compact?: boolean;
  foilId?: CardFoilId;
  textureId?: CardTextureId;
  cardStyle?: CardStyleId;
  starCount?: number;
  onLongPress?: () => void;
}

const STATUS_TEXT_CLASS: Record<AttendanceRecord['status'], string> = {
  present: 'text-[#166534]',
  absent: 'text-[#9f1239]',
  late: 'text-[#92400e]',
  holiday: 'text-[#075985]',
  other: 'text-[#5b21b6]',
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const StudentIdCard3D = memo(function StudentIdCard3D({
  account,
  todayRecord,
  compact = false,
  foilId = 'aurora',
  textureId,
  cardStyle,
  starCount,
  onLongPress,
}: StudentIdCard3DProps) {
  const liveStarCount = useProfileStarCount(account.id);
  const displayStarCount = starCount ?? liveStarCount;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    pointerType: string;
    captured: boolean;
    startX: number;
    startY: number;
    baseRotY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    pointerType: 'mouse',
    captured: false,
    startX: 0,
    startY: 0,
    baseRotY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    moved: false,
  });

  const rotYRef = useRef(0);
  const interactingRef = useRef(false);
  const sequenceTimersRef = useRef<number[]>([]);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [isAutoShimmer, setIsAutoShimmer] = useState(false);
  const [transformTransition, setTransformTransition] = useState(
    'transform 820ms cubic-bezier(0.22, 1.38, 0.36, 1)'
  );
  const [glare, setGlare] = useState({ x: 50, y: 35, foilX: 48, foilY: 42 });

  const applyRotation = useCallback((nextX: number, nextY: number) => {
    rotYRef.current = nextY;
    setRotX(nextX);
    setRotY(nextY);
  }, []);

  useEffect(() => {
    rotYRef.current = rotY;
  }, [rotY]);

  useEffect(() => {
    interactingRef.current = isDragging || isHovering;
  }, [isDragging, isHovering]);

  const clearSequenceTimers = useCallback(() => {
    for (const id of sequenceTimersRef.current) {
      window.clearTimeout(id);
    }
    sequenceTimersRef.current = [];
    setIsAutoShimmer(false);
  }, []);

  const scheduleSequenceTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      sequenceTimersRef.current = sequenceTimersRef.current.filter((x) => x !== id);
      fn();
    }, delayMs);
    sequenceTimersRef.current.push(id);
  }, []);

  const updateFoilFromAngles = useCallback((nextRotX: number, nextRotY: number) => {
    const normY = (((nextRotY % 360) + 360) % 360) / 360;
    const foilX = 10 + ((normY * 200) % 80);
    const foilY = clamp(50 - nextRotX * 2.1, 10, 90);
    const glareX = clamp(50 + Math.sin((nextRotY * Math.PI) / 180) * 42, 8, 92);
    const glareY = clamp(50 - nextRotX * 2.2, 10, 90);
    setGlare({ x: glareX, y: glareY, foilX, foilY });
  }, []);

  const playGentleTilt = useCallback(() => {
    if (interactingRef.current || document.hidden) return;
    clearSequenceTimers();
    const baseFacing = Math.round(rotYRef.current / 180) * 180;
    setIsAutoShimmer(true);

    // Phase 1: subtle lift & tilt left
    setTransformTransition('transform 680ms cubic-bezier(0.25, 0.9, 0.35, 1)');
    applyRotation(6.5, baseFacing - 10.5);
    updateFoilFromAngles(6.5, baseFacing - 10.5);

    // Phase 2: soft rock across to the right
    scheduleSequenceTimer(() => {
      if (interactingRef.current || document.hidden) return;
      setTransformTransition('transform 840ms cubic-bezier(0.42, 0, 0.32, 1)');
      applyRotation(-4.5, baseFacing + 10);
      updateFoilFromAngles(-4.5, baseFacing + 10);
    }, 690);

    // Phase 3: settle back flat with gentle spring bounce
    scheduleSequenceTimer(() => {
      if (interactingRef.current || document.hidden) return;
      setTransformTransition('transform 860ms cubic-bezier(0.22, 1.24, 0.36, 1)');
      applyRotation(0, baseFacing);
      setGlare({ x: 50, y: 35, foilX: 48, foilY: 42 });
    }, 1540);

    // End shimmer highlight
    scheduleSequenceTimer(() => {
      setIsAutoShimmer(false);
    }, 2420);
  }, [applyRotation, clearSequenceTimers, scheduleSequenceTimer, updateFoilFromAngles]);

  const playAutoFlip = useCallback(() => {
    if (interactingRef.current || document.hidden) return;
    clearSequenceTimers();
    const baseFacing = Math.round(rotYRef.current / 180) * 180;
    const flippedFacing = baseFacing + 180;
    setIsAutoShimmer(true);

    // Flip 180° with spring overshoot
    setTransformTransition('transform 820ms cubic-bezier(0.22, 1.38, 0.36, 1)');
    applyRotation(0, flippedFacing);
    updateFoilFromAngles(0, flippedFacing);

    // Hold 1.5s after finishing flip, then spring flip back to front
    scheduleSequenceTimer(() => {
      if (interactingRef.current || document.hidden) return;
      setTransformTransition('transform 820ms cubic-bezier(0.22, 1.38, 0.36, 1)');
      applyRotation(0, baseFacing);
      updateFoilFromAngles(0, baseFacing);
    }, 820 + 1500);

    scheduleSequenceTimer(() => {
      setIsAutoShimmer(false);
    }, 820 + 1500 + 860);
  }, [applyRotation, clearSequenceTimers, scheduleSequenceTimer, updateFoilFromAngles]);

  const rafMoveRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{
    clientX: number;
    clientY: number;
    isDrag: boolean;
  } | null>(null);

  const cancelPendingMoveRaf = useCallback(() => {
    if (rafMoveRef.current !== null) {
      window.cancelAnimationFrame(rafMoveRef.current);
      rafMoveRef.current = null;
    }
    pendingPointerRef.current = null;
  }, []);

  // Gentle idle tilt shimmer shortly after open, then spring auto-flip every 20s (hold 1.5s, flip back)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (prefersReduced) return;

    const initialTiltId = window.setTimeout(() => {
      playGentleTilt();
    }, 500);

    const flipIntervalId = window.setInterval(() => {
      if (interactingRef.current || document.hidden) return;
      playAutoFlip();
    }, 20_000);

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearSequenceTimers();
        return;
      }
      if (!dragState.current.active) {
        const snappedY = Math.round(rotYRef.current / 180) * 180;
        setTransformTransition('transform 420ms cubic-bezier(0.22, 1, 0.36, 1)');
        applyRotation(0, snappedY);
        setGlare({ x: 50, y: 35, foilX: 48, foilY: 42 });
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(initialTiltId);
      window.clearInterval(flipIntervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cancelPendingMoveRaf();
      clearSequenceTimers();
    };
  }, [applyRotation, cancelPendingMoveRaf, clearSequenceTimers, playAutoFlip, playGentleTilt]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    clearSequenceTimers();
    cancelPendingMoveRaf();
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    const now = performance.now();
    const shouldCaptureNow = e.pointerType === 'mouse';
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      captured: shouldCaptureNow,
      startX: e.clientX,
      startY: e.clientY,
      baseRotY: rotYRef.current,
      lastX: e.clientX,
      lastTime: now,
      velocityX: 0,
      moved: false,
    };
    setIsDragging(shouldCaptureNow);
    if (shouldCaptureNow) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (onLongPress && e.button !== 2) {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        if (dragState.current.active && !dragState.current.moved) {
          longPressTriggeredRef.current = true;
          dragState.current.active = false;
          setIsDragging(false);
          onLongPress();
        }
      }, 480);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;

    const isDrag = dragState.current.active;
    if (isDrag) {
      const dx = e.clientX - dragState.current.startX;
      const dy = e.clientY - dragState.current.startY;
      const isTouch = dragState.current.pointerType !== 'mouse';

      if (isTouch && !dragState.current.captured) {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
          // User is scrolling vertically; let browser pan smoothly without rotating the card.
          return;
        }
        if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) {
          dragState.current.captured = true;
          dragState.current.moved = true;
          setIsDragging(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors when pointer is already released/cancelled
          }
        } else {
          return;
        }
      }

      const now = performance.now();
      const dt = Math.max(8, now - dragState.current.lastTime);
      dragState.current.velocityX = (e.clientX - dragState.current.lastX) / dt;
      dragState.current.lastX = e.clientX;
      dragState.current.lastTime = now;

      if (Math.hypot(dx, dy) > 6) {
        dragState.current.moved = true;
        clearLongPressTimer();
      }
    } else {
      clearSequenceTimers();
    }

    pendingPointerRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      isDrag,
    };

    if (rafMoveRef.current !== null) return;
    rafMoveRef.current = window.requestAnimationFrame(() => {
      rafMoveRef.current = null;
      const sample = pendingPointerRef.current;
      const stageEl = stageRef.current;
      if (!sample || !stageEl) return;
      pendingPointerRef.current = null;

      if (sample.isDrag && dragState.current.active) {
        const dx = sample.clientX - dragState.current.startX;
        const dy = sample.clientY - dragState.current.startY;
        const nextY = dragState.current.baseRotY + dx * 0.72;
        const nextX =
          dragState.current.pointerType !== 'mouse'
            ? 0
            : clamp(-dy * 0.25, -22, 22);
        applyRotation(nextX, nextY);
        updateFoilFromAngles(nextX, nextY);
        return;
      }

      if (!sample.isDrag && !dragState.current.active) {
        const rect = stageEl.getBoundingClientRect();
        const px = clamp((sample.clientX - rect.left) / rect.width, 0, 1);
        const py = clamp((sample.clientY - rect.top) / rect.height, 0, 1);
        const baseFacing = Math.round(rotYRef.current / 180) * 180;
        const tiltY = (px - 0.5) * 20;
        const tiltX = (0.5 - py) * 16;
        setIsHovering(true);
        setTransformTransition('transform 140ms cubic-bezier(0.16, 1, 0.3, 1)');
        applyRotation(tiltX, baseFacing + tiltY);
        setGlare({
          x: px * 100,
          y: py * 100,
          foilX: 15 + px * 70,
          foilY: 15 + py * 70,
        });
      }
    });
  };

  const handlePointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    clearLongPressTimer();
    if (!dragState.current.active) return;
    cancelPendingMoveRaf();

    if (
      dragState.current.pointerId !== null &&
      e.currentTarget.hasPointerCapture(dragState.current.pointerId)
    ) {
      e.currentTarget.releasePointerCapture(dragState.current.pointerId);
    }

    dragState.current.active = false;
    dragState.current.pointerId = null;
    dragState.current.captured = false;
    setIsDragging(false);

    const snappedY = Math.round(dragState.current.baseRotY / 180) * 180;
    setTransformTransition('transform 420ms cubic-bezier(0.22, 1, 0.36, 1)');
    applyRotation(0, snappedY);
    updateFoilFromAngles(0, snappedY);
  };

  const finishInteraction = (e: PointerEvent<HTMLDivElement>) => {
    clearLongPressTimer();
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (!dragState.current.active) return;
    cancelPendingMoveRaf();

    if (
      dragState.current.pointerId !== null &&
      e.currentTarget.hasPointerCapture(dragState.current.pointerId)
    ) {
      e.currentTarget.releasePointerCapture(dragState.current.pointerId);
    }

    const wasClick = !dragState.current.moved;
    const velocityX = dragState.current.velocityX;
    const baseRotY = dragState.current.baseRotY;
    dragState.current.active = false;
    dragState.current.pointerId = null;
    dragState.current.captured = false;
    setIsDragging(false);

    // Springy overshoot bounce curve on release & tap flip
    setTransformTransition('transform 780ms cubic-bezier(0.22, 1.24, 0.36, 1)');
    const currentRotY = rotYRef.current;

    if (wasClick) {
      // Short tap flips cleanly between front and back
      const currentSnap = Math.round(currentRotY / 180) * 180;
      const nextFlip = currentSnap + 180;
      applyRotation(0, nextFlip);
      updateFoilFromAngles(0, nextFlip);
    } else {
      // Velocity-assisted swipe snap
      const momentumBoost = clamp(velocityX * 155, -140, 140);
      const projectedY = currentRotY + momentumBoost;
      let snappedY = Math.round(projectedY / 180) * 180;
      // If user swiped briskly in one direction without crossing 90°, snap to that side
      if (snappedY === Math.round(baseRotY / 180) * 180 && Math.abs(velocityX) > 0.45) {
        snappedY += velocityX > 0 ? 180 : -180;
      }
      applyRotation(0, snappedY);
      updateFoilFromAngles(0, snappedY);
    }
  };

  const handlePointerLeave = () => {
    if (dragState.current.active) return;
    setIsHovering(false);
    const snappedY = Math.round(rotYRef.current / 180) * 180;
    setTransformTransition('transform 680ms cubic-bezier(0.22, 1.2, 0.36, 1)');
    applyRotation(0, snappedY);
    setGlare({ x: 50, y: 35, foilX: 48, foilY: 42 });
  };

  const isActiveTilt = isDragging || isHovering || isAutoShimmer;
  const foilVars = {
    '--glare-x': `${glare.x}%`,
    '--glare-y': `${glare.y}%`,
    '--foil-x': `${glare.foilX}%`,
    '--foil-y': `${glare.foilY}%`,
    '--rim-angle': `${Math.round(130 + rotY * 1.4 - rotX * 2)}deg`,
    '--glare-opacity': isActiveTilt ? '0.88' : '0.62',
    '--sheen-opacity': isActiveTilt ? '0.88' : '0.64',
  } as CSSProperties;

  const displayName = account.profile.displayName || account.handle;
  const classroom = formatClassLabel(account.profile, account.handle);
  const syncCode = formatRoomSyncCode(account.profile, account.handle);
  const cardBgDataUrl = account.profile.cardBgDataUrl ?? null;
  const cardBackBgDataUrl = account.profile.cardBackBgDataUrl ?? null;
  const activeTexture = textureId ?? resolveCardTexture(account.profile.cardTexture);
  const activeStyle = cardStyle ?? resolveCardStyle(account.profile.cardStyle);
  const isTicket = activeStyle === 'ticket';
  const isReceipt = activeStyle === 'receipt';
  const isStub = activeStyle === 'minimal';
  const isStamp = activeStyle === 'frame';
  const isShaped = isTicket || isReceipt || isStub || isStamp;
  const paddingClass = compact
    ? isTicket
      ? 'px-6 py-5'
      : isReceipt
        ? 'px-5 pt-5 pb-7'
        : isStub
          ? 'px-6 py-5'
          : isStamp
            ? 'px-6 py-6'
            : 'p-5'
    : isTicket
      ? 'px-7 sm:px-8 py-6'
      : isReceipt
        ? 'px-6 pt-6 pb-9'
        : isStub
          ? 'px-7 py-6'
          : isStamp
            ? 'px-7 py-7'
            : 'p-6';
  const outerFaceClass = isShaped
    ? 'student-id-face student-id-face--shaped'
    : 'student-id-face student-id-rim rounded-[30px]';
  const shapeMaskClass = isTicket
    ? 'student-id-shape--ticket'
    : isReceipt
      ? 'student-id-shape--receipt'
      : isStub
        ? 'student-id-shape--stub'
        : isStamp
          ? 'student-id-shape--stamp'
          : '';
  const innerRadiusClass = isShaped ? shapeMaskClass : 'rounded-[27.75px]';
  const backInnerRadiusClass = isShaped ? shapeMaskClass : 'rounded-[28.5px]';
  const overlayRadiusClass = isShaped ? '' : 'rounded-[27.75px]';
  const backOverlayRadiusClass = isShaped ? '' : 'rounded-[28.5px]';
  const depthSmClass = isShaped ? '' : 'student-id-depth-sm';
  const depthMdClass = isShaped ? '' : 'student-id-depth-md';

  const frontSurface = (
    <div
      className={`student-id-surface student-id-surface--front relative overflow-hidden ${innerRadiusClass} ${paddingClass}`}
    >
      {/* Optional custom card background image */}
      {cardBgDataUrl && (
        <>
          <img
            src={cardBgDataUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-white/68 pointer-events-none"
          />
        </>
      )}

      {/* Multi-layer holographic iridescent foil + texture + sweeping light beam */}
      <div
        className={`student-id-holo student-id-holo--front absolute inset-0 ${overlayRadiusClass} ${
          isActiveTilt ? '' : 'student-id-holo--idle'
        }`}
      />
      <div
        className={`student-id-texture student-id-texture--${activeTexture} absolute inset-0 ${overlayRadiusClass}`}
      />
      <div
        className={`student-id-sheen student-id-sheen--front absolute inset-0 ${overlayRadiusClass}`}
      />
      <div className="student-id-beam absolute inset-y-0 -left-1/3 w-1/2 opacity-75" />

      {/* Dashed tear-off perforation line aligned with side notches on Stub Pass */}
      {isStub && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[18px] right-[18px] top-[68%] border-t-[1.5px] border-dashed border-[#334155]/30 z-[6]"
        />
      )}

      {/* Subtle delicate inner postage frame on Stamp card */}
      {isStamp && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[12px] border border-dashed border-black/15 rounded-[4px] z-[6]"
        />
      )}

      {syncCode && (
        <span
          aria-label={`รหัสห้อง ${syncCode}`}
          className={`student-id-code-vertical pointer-events-none select-none absolute z-20 text-[15.5px] sm:text-[17px] font-bold text-[#7a8796]/65 ${
            isTicket
              ? 'right-[16px] top-1/2 -translate-y-1/2'
              : isReceipt
                ? 'right-[12px] bottom-[24px]'
                : isStamp
                  ? 'right-[18px] bottom-[22px]'
                  : isStub
                    ? 'right-[14px] top-[18px]'
                    : 'right-[10px] bottom-[16px]'
          }`}
        >
          {syncCode}
        </span>
      )}

      <div
        className={`relative z-10 ${
          syncCode
            ? isTicket
              ? 'pr-8'
              : isReceipt
                ? 'pr-7'
                : isStamp
                  ? 'pr-8'
                  : 'pr-6'
            : ''
        }`}
      >
        <div className={`${depthSmClass} flex items-center justify-between gap-3 mb-5`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <BenchamaEmblem className="h-10 w-auto shrink-0 drop-shadow-[0_4px_10px_rgba(255,193,7,0.24)]" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold tracking-[-0.01em] text-[#1f262e] leading-tight">
                BenchamaID
              </p>
              <p className="text-[11px] text-[#455a72] leading-tight">
                Benchamarachuthit Chanthaburi
              </p>
            </div>
          </div>

          {classroom && (
            <span className="text-[13.5px] font-semibold text-[#2b3c4f] whitespace-nowrap shrink-0">
              {classroom}
            </span>
          )}
        </div>

        <div className={`${depthMdClass} flex items-center gap-4`}>
          <div className="w-[82px] h-[82px] sm:w-[90px] sm:h-[90px] rounded-full bg-white border-[3px] border-white shadow-[0_8px_22px_rgba(15,23,42,0.14),0_0_0_2px_rgba(0,0,0,0.3)] flex items-center justify-center overflow-hidden shrink-0">
            {account.profile.avatarDataUrl ? (
              <img
                src={account.profile.avatarDataUrl}
                alt={displayName}
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
              />
            ) : (
              <User className="w-10 h-10 text-[#64748b]" strokeWidth={1.8} />
            )}
          </div>

          <div className="min-w-0">
            <h2 className="text-[22px] sm:text-[24px] leading-snug font-bold text-[#2b3036] flex items-center gap-1.5 min-w-0">
              <span className="truncate">{displayName}</span>
              <VerifiedBadge
                account={account}
                className="w-5 h-5 sm:w-[22px] sm:h-[22px]"
              />
            </h2>
            <p className="text-[14.5px] font-medium text-[#5f7690] truncate">
              @{account.handle}
            </p>
          </div>
        </div>

        <div
          className={`${depthSmClass} mt-5 pt-4 ${
            isReceipt
              ? 'border-t-2 border-dashed border-black/30'
              : 'border-t border-black/30'
          }`}
        >
          <p className="text-[14.5px] leading-relaxed text-[#3d4d5e] break-words">
            {!isStarsHiddenAccount(account) && (
              <span
                aria-label={`${displayStarCount} ดาว`}
                className="inline-flex items-center gap-1.5 align-middle mr-2.5 px-2.5 py-[3px] -translate-y-[1px] rounded-full bg-black/30 text-white font-bold text-[13.5px] leading-tight tabular-nums select-none"
              >
                <Star
                  className="w-[15px] h-[15px] shrink-0"
                  fill="#facc15"
                  stroke="none"
                />
                <span>{formatStarCount(displayStarCount)}</span>
              </span>
            )}
            <span>{account.profile.bio || 'ยังไม่ได้เพิ่มคำอธิบายโปรไฟล์'}</span>
          </p>
          {todayRecord && (
            <p className="mt-2 text-[13px] text-[#5f7690]">
              สถานะวันนี้ ·{' '}
              <span
                className={`font-semibold ${STATUS_TEXT_CLASS[todayRecord.status]}`}
              >
                {ATTENDANCE_META[todayRecord.status].label}
              </span>
              {' · '}
              {formatThaiTime(todayRecord.updatedAt)} น.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const backSurface = (
    <div
      className={`student-id-foil-grid relative w-full h-full overflow-hidden flex flex-col items-center justify-center text-center ${backInnerRadiusClass} ${paddingClass}`}
    >
      {cardBackBgDataUrl && (
        <>
          <img
            src={cardBackBgDataUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-white/55 pointer-events-none"
          />
        </>
      )}
      <div
        className={`student-id-holo absolute inset-0 ${backOverlayRadiusClass} ${
          isActiveTilt ? '' : 'student-id-holo--idle'
        }`}
      />
      <div
        className={`student-id-texture student-id-texture--${activeTexture} absolute inset-0 ${backOverlayRadiusClass}`}
      />
      <div className={`student-id-sheen absolute inset-0 ${backOverlayRadiusClass}`} />
      <div className="student-id-beam absolute inset-y-0 -left-1/3 w-1/2" />

      {isStub && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[18px] right-[18px] top-[68%] border-t-[1.5px] border-dashed border-[#334155]/30 z-[6]"
        />
      )}

      {isStamp && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[12px] border border-dashed border-black/15 rounded-[4px] z-[6]"
        />
      )}

      <div className={`relative z-10 ${depthMdClass} flex flex-col items-center`}>
        <BenchamaEmblem className="h-[74px] w-auto mb-3 drop-shadow-[0_8px_18px_rgba(255,193,7,0.26)]" />
        <p className="text-[19px] font-bold tracking-[-0.015em] text-[#28323e]">
          BenchamaID
        </p>
        <p className="mt-1 text-[13.5px] font-medium text-[#546d8a]">
          @{account.handle}
        </p>
        <div
          className={`mt-4 w-24 ${
            isReceipt
              ? 'border-t-2 border-dashed border-black/30'
              : 'h-[1px] bg-black/30'
          }`}
        />
        <p className="mt-3 text-[12px] text-[#5c738f]">
          เกียรติเลื่องลือ คือผลงาน การฝึกฝน
        </p>
      </div>
    </div>
  );

  const shadowCos = Math.abs(Math.cos((rotY * Math.PI) / 180));
  const groundShadowStyle: CSSProperties = {
    transform: `translateY(${Math.round(clamp(rotX * 0.25, -4, 4))}px) scaleX(${(
      0.28 + shadowCos * 0.72
    ).toFixed(3)})`,
    opacity: (0.42 + shadowCos * 0.58).toFixed(3),
    transition: isDragging
      ? 'none'
      : 'transform 620ms cubic-bezier(0.16, 1, 0.3, 1), opacity 620ms cubic-bezier(0.16, 1, 0.3, 1)',
  };

  return (
    <div className="w-full select-none">
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishInteraction}
        onPointerCancel={handlePointerCancel}
        onPointerLeave={handlePointerLeave}
        onContextMenu={(e) => {
          if (onLongPress) {
            e.preventDefault();
            clearLongPressTimer();
            onLongPress();
          }
        }}
        aria-label="การ์ด BenchamaID แบบสามมิติ ลากเพื่อหมุนหรือแตะเพื่อพลิกด้าน"
        className={`student-id-stage relative w-full ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Clean 2D ground shadow underneath card (shared across classic, ticket & receipt) */}
        <div
          aria-hidden="true"
          className="student-id-ground-shadow"
          style={groundShadowStyle}
        />

        <div
          data-foil={foilId}
          className="student-id-body relative z-10 w-full"
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
            transition: isDragging ? 'none' : transformTransition,
            ...foilVars,
          }}
        >
          {/* FRONT FACE with vivid pearlescent iridescent foil, texture & shape */}
          <div
            className={`${outerFaceClass} student-id-face--front`}
            style={{ zIndex: Math.cos((rotY * Math.PI) / 180) < 0 ? 1 : 2 }}
          >
            {frontSurface}
          </div>

          {/* BACK FACE with matching style & texture */}
          <div
            aria-hidden="true"
            className={`${outerFaceClass} student-id-face--back absolute inset-0`}
            style={{ zIndex: Math.cos((rotY * Math.PI) / 180) < 0 ? 2 : 1 }}
          >
            {backSurface}
          </div>
        </div>
      </div>
    </div>
  );
});
