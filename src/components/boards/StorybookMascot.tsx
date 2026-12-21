import React, { useEffect, useRef, useState } from 'react';
import type { ParticipantData } from '../../types';
import {
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
  type MascotAnimPose,
} from '../../lib/mascotSprites';

export interface Waypoint2D {
  x: number; // percentage 0..100 of 16:9 stage
  y: number; // percentage 0..100 of 16:9 stage
}

interface StorybookMascotProps {
  participant: ParticipantData;
  waypoints: Waypoint2D[];
  targetIndex: number;
  slotOffset: { dx: number; dy: number };
  isTurn: boolean;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  sizeClass?: string;
  hidden?: boolean;
  onClick?: () => void;
}

function hashUid(uid: string): number {
  let h = 0;
  for (let i = 0; i < uid.length; i++) {
    h = (h * 31 + uid.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * Collectible 2.5D Storybook Miniature Figurine with real 4-frame sprite animation:
 * - Organic idle + blink loop (desynchronized per mascot)
 * - Dynamic mid-air hop sprite paired with parabolic jump arc + squash & stretch
 * - Joyful celebrate/cheer sprite when earning points, receiving stickers, finishing, or clicked
 */
export const StorybookMascot: React.FC<StorybookMascotProps> = ({
  participant,
  waypoints,
  targetIndex,
  slotOffset,
  isTurn,
  sprites,
  sizeClass = 'w-[6.8%] min-w-[58px] max-w-[100px]',
  hidden = false,
  onClick,
}) => {
  const mascotId = resolveMascotId(participant.avatarStyle);
  const meta = getMascotMeta(participant.avatarStyle);
  const assets = sprites[mascotId];
  const [hovered, setHovered] = useState(false);

  // Sprite frame animation states
  const [isBlinking, setIsBlinking] = useState(false);
  const [isHoppingPose, setIsHoppingPose] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);

  const safeTarget = Math.max(0, Math.min(waypoints.length - 1, targetIndex));
  const initialWp = waypoints[safeTarget] || { x: 50, y: 50 };

  const [pos, setPos] = useState({
    x: initialWp.x + slotOffset.dx,
    y: initialWp.y + slotOffset.dy,
    jumpPx: 0,
    scaleX: 1,
    scaleY: 1,
    facingLeft: false,
  });

  const currentIdxRef = useRef(safeTarget);
  const queueRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const animatingRef = useRef(false);
  const celebrateTimerRef = useRef<number | null>(null);
  const prevScoreRef = useRef(participant.score);
  const prevStickersRef = useRef(participant.stickerCount);
  const slotRef = useRef(slotOffset);
  slotRef.current = slotOffset;
  const waypointsRef = useRef(waypoints);
  waypointsRef.current = waypoints;

  const triggerCelebration = (durationMs = 1750) => {
    setIsCelebrating(true);
    if (celebrateTimerRef.current !== null) {
      window.clearTimeout(celebrateTimerRef.current);
    }
    celebrateTimerRef.current = window.setTimeout(() => {
      setIsCelebrating(false);
      celebrateTimerRef.current = null;
    }, durationMs);
  };

  // Trigger joyful celebration cheer whenever the participant earns points or a sticker
  useEffect(() => {
    if (
      participant.score > prevScoreRef.current ||
      participant.stickerCount > prevStickersRef.current
    ) {
      triggerCelebration(1900);
    }
    prevScoreRef.current = participant.score;
    prevStickersRef.current = participant.stickerCount;
  }, [participant.score, participant.stickerCount]);

  // Organic desynchronized idle blink cycle (gives each mascot real life even while waiting)
  useEffect(() => {
    let active = true;
    let blinkTimeout: number | null = null;
    let unblinkTimeout: number | null = null;
    const seedOffset = (hashUid(participant.uid) % 7) * 280;

    const scheduleBlink = (initialDelay?: number) => {
      const waitMs =
        initialDelay !== undefined
          ? initialDelay
          : 2100 + Math.round(Math.random() * 2300);
      blinkTimeout = window.setTimeout(() => {
        if (!active) return;
        setIsBlinking(true);
        const holdMs = 220 + Math.round(Math.random() * 140);
        unblinkTimeout = window.setTimeout(() => {
          if (!active) return;
          setIsBlinking(false);
          // 28% chance of a playful happy double-blink
          if (Math.random() < 0.28) {
            scheduleBlink(190);
          } else {
            scheduleBlink();
          }
        }, holdMs);
      }, waitMs);
    };

    scheduleBlink(1200 + seedOffset);

    return () => {
      active = false;
      if (blinkTimeout !== null) window.clearTimeout(blinkTimeout);
      if (unblinkTimeout !== null) window.clearTimeout(unblinkTimeout);
    };
  }, [participant.uid]);

  const clampedCurrentIdx = Math.max(
    0,
    Math.min(waypoints.length - 1, currentIdxRef.current)
  );
  const currentWaypoint = waypoints[clampedCurrentIdx] || initialWp;

  // Clear hover badge when mascot is hidden (e.g., entering Edit Mode)
  useEffect(() => {
    if (hidden) setHovered(false);
  }, [hidden]);

  // Keep synced whenever tile waypoint coordinates or slotOffset change while idle
  useEffect(() => {
    if (!animatingRef.current) {
      currentIdxRef.current = clampedCurrentIdx;
      setPos((prev) => ({
        ...prev,
        x: currentWaypoint.x + slotOffset.dx,
        y: currentWaypoint.y + slotOffset.dy,
      }));
    }
  }, [clampedCurrentIdx, currentWaypoint.x, currentWaypoint.y, slotOffset.dx, slotOffset.dy]);

  // Enqueue step-by-step hop sequence when targetIndex changes
  useEffect(() => {
    const startIdx =
      queueRef.current.length > 0
        ? queueRef.current[queueRef.current.length - 1]
        : currentIdxRef.current;

    if (safeTarget === startIdx) {
      if (!animatingRef.current) {
        const wp = waypointsRef.current[safeTarget] || { x: 50, y: 50 };
        setPos((prev) => ({
          ...prev,
          x: wp.x + slotRef.current.dx,
          y: wp.y + slotRef.current.dy,
          jumpPx: 0,
          scaleX: 1,
          scaleY: 1,
        }));
      }
      return;
    }

    const diff = safeTarget - startIdx;
    if (Math.abs(diff) <= 8) {
      const step = diff > 0 ? 1 : -1;
      for (let i = startIdx + step; step > 0 ? i <= safeTarget : i >= safeTarget; i += step) {
        queueRef.current.push(i);
      }
    } else {
      queueRef.current.push(safeTarget);
    }

    const runNextHop = () => {
      const nextIdx = queueRef.current.shift();
      if (nextIdx === undefined) {
        animatingRef.current = false;
        setIsHoppingPose(false);
        const finalWp = waypointsRef.current[currentIdxRef.current] || { x: 50, y: 50 };
        setPos((prev) => ({
          ...prev,
          x: finalWp.x + slotRef.current.dx,
          y: finalWp.y + slotRef.current.dy,
          jumpPx: 0,
          scaleX: 1,
          scaleY: 1,
        }));
        // Quick cheerful arrival pose after landing a move
        triggerCelebration(900);
        return;
      }

      animatingRef.current = true;
      const fromWp = waypointsRef.current[currentIdxRef.current] || { x: 50, y: 50 };
      const toWp = waypointsRef.current[nextIdx] || { x: 50, y: 50 };
      const fromX = fromWp.x + slotRef.current.dx;
      const fromY = fromWp.y + slotRef.current.dy;
      const toX = toWp.x + slotRef.current.dx;
      const toY = toWp.y + slotRef.current.dy;
      const facingLeft = toX < fromX - 0.3;

      const hopDurationMs = 340;
      const startTime = performance.now();

      const stepFrame = (now: number) => {
        const t = Math.min(1, (now - startTime) / hopDurationMs);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const x = fromX + (toX - fromX) * ease;
        const y = fromY + (toY - fromY) * ease;

        // Parabolic hop arc
        const arc = Math.sin(t * Math.PI);
        const jumpPx = arc * 42;

        // Swap to dynamic mid-air hop sprite frame during flight
        setIsHoppingPose(t > 0.14 && t < 0.86);

        // Tactile squash & stretch on takeoff and landing
        let scaleX = 1;
        let scaleY = 1;
        if (t < 0.15) {
          const p = t / 0.15;
          scaleX = 1 + 0.12 * Math.sin(p * Math.PI);
          scaleY = 1 - 0.11 * Math.sin(p * Math.PI);
        } else if (t < 0.8) {
          scaleX = 1 - 0.05 * arc;
          scaleY = 1 + 0.07 * arc;
        } else {
          const p = (t - 0.8) / 0.2;
          const sq = Math.sin(p * Math.PI);
          scaleX = 1 + 0.13 * sq;
          scaleY = 1 - 0.12 * sq;
        }

        setPos({ x, y, jumpPx, scaleX, scaleY, facingLeft });

        if (t < 1) {
          rafRef.current = requestAnimationFrame(stepFrame);
        } else {
          currentIdxRef.current = nextIdx;
          runNextHop();
        }
      };

      rafRef.current = requestAnimationFrame(stepFrame);
    };

    if (!animatingRef.current) {
      runNextHop();
    }
  }, [safeTarget]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (celebrateTimerRef.current !== null) window.clearTimeout(celebrateTimerRef.current);
    };
  }, []);

  // Resolve active sprite frame priority: Hop > Celebrate > Blink > Idle
  const activePose: MascotAnimPose = isHoppingPose
    ? 'hop'
    : isCelebrating
      ? 'celebrate'
      : isBlinking
        ? 'blink'
        : 'idle';

  const activeSpriteUrl = assets?.frames?.[activePose] || assets?.spriteUrl;
  const firstName = participant.displayName.split(' ')[0];
  const shadowScale = Math.max(0.55, 1 - pos.jumpPx / 95);
  const shadowOpacity = Math.max(0.18, 0.42 - pos.jumpPx / 150);

  return (
    <div
      aria-hidden={hidden || undefined}
      style={{
        left: `${pos.x}%`,
        top: `${pos.y}%`,
        zIndex: 100 + Math.round(pos.y * 10),
        transformOrigin: 'bottom center',
        opacity: hidden ? 0 : 1,
        pointerEvents: hidden ? 'none' : undefined,
      }}
      className={`absolute -translate-x-1/2 -translate-y-[84%] ${sizeClass} aspect-[0.88] select-none transition-opacity duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]`}
      onMouseEnter={() => {
        if (!hidden) setHovered(true);
      }}
      onMouseLeave={() => setHovered(false)}
      onClick={(e) => {
        if (hidden) return;
        e.stopPropagation();
        triggerCelebration(1200);
        onClick?.();
      }}
    >
      {/* Dynamic Contact Shadow directly under brass pedestal */}
      <div
        aria-hidden="true"
        style={{
          transform: `translate(-50%, 0) scale(${shadowScale})`,
          opacity: shadowOpacity,
        }}
        className="pointer-events-none absolute left-1/2 bottom-[2%] w-[72%] h-[19%] rounded-full bg-[#1C140D] blur-[4px] transition-opacity"
      />

      {/* Subtle Golden Ground Turn Ring */}
      <div
        aria-hidden="true"
        style={{
          borderColor: isTurn ? '#F59E0B' : participant.avatarColor,
          boxShadow: isTurn
            ? '0 0 14px rgba(245, 158, 11, 0.72), inset 0 0 8px rgba(254, 243, 199, 0.55)'
            : 'none',
          opacity: isTurn ? 0.95 : hovered ? 0.72 : 0.42,
        }}
        className={`pointer-events-none absolute left-1/2 bottom-[0%] -translate-x-1/2 w-[76%] h-[22%] rounded-full border-2 ${
          isTurn ? 'animate-pulse' : ''
        }`}
      />

      {/* Joyful Mini Golden Sparkles During Celebration Pose */}
      {isCelebrating && !isHoppingPose && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-2 flex justify-between px-1">
          <span className="mascot-sparkle text-[11px] text-[#F59E0B]">✦</span>
          <span className="mascot-sparkle text-[13px] text-[#FBBF24]" style={{ animationDelay: '0.18s' }}>
            ★
          </span>
        </div>
      )}

      {/* Animated Collectible Figurine Body */}
      <button
        type="button"
        tabIndex={hidden ? -1 : 0}
        aria-label={`${participant.displayName} (${meta.name})`}
        style={{
          transform: `translate3d(0, ${-pos.jumpPx}px, 0) scale(${
            hidden ? pos.scaleX * 0.92 : pos.scaleX
          }, ${hidden ? pos.scaleY * 0.92 : pos.scaleY})`,
          transformOrigin: '50% 92%',
        }}
        className={`relative w-full h-full flex items-end justify-center cursor-pointer focus-visible:outline-none group ${
          pos.jumpPx < 1
            ? 'transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]'
            : 'transition-none'
        }`}
      >
        <div
          className={`w-full h-full flex items-end justify-center ${
            isCelebrating && pos.jumpPx < 1
              ? 'mascot-celebrate-bounce'
              : pos.jumpPx < 1
                ? isTurn
                  ? 'mascot-turn-bob'
                  : 'mascot-idle-bob'
                : ''
          }`}
          style={{
            transform: pos.facingLeft ? 'scaleX(-1)' : 'scaleX(1)',
          }}
        >
          {activeSpriteUrl ? (
            <img
              src={activeSpriteUrl}
              alt={meta.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-contain drop-shadow-[0_6px_8px_rgba(32,21,10,0.34)] transition-transform duration-150 group-hover:scale-[1.06]"
            />
          ) : (
            /* Zero-Broken-Image Collectible Figurine Fallback */
            <div className="w-[78%] h-[84%] flex flex-col items-center justify-end">
              <div
                className="w-11 h-11 rounded-full flex items-center justify-center text-2xl border-2 border-[#FFF8EA] shadow-md mb-[-6px] z-10"
                style={{ backgroundColor: participant.avatarColor }}
              >
                {meta.emoji}
              </div>
              <div className="w-12 h-3.5 rounded-full bg-gradient-to-b from-[#E9C46A] via-[#C6933A] to-[#8A5F1A] border border-[#FDE68A]/70 shadow-sm" />
            </div>
          )}
        </div>
      </button>

      {/* Floating Compact Name Pill Strictly Above Head (Active Turn or Hover Only) */}
      {(isTurn || hovered) && (
        <div
          style={{
            transform: `translate(-50%, ${-pos.jumpPx}px)`,
          }}
          className={`pointer-events-none absolute left-1/2 -top-6 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-tight shadow-md border transition-opacity ${
            isTurn
              ? 'bg-[#2B2118]/92 text-[#FFF8EA] border-[#F59E0B]/85'
              : 'bg-[#FFFBF2]/95 text-[#2B2118] border-[#E7D8C3]'
          }`}
        >
          {firstName}
        </div>
      )}
    </div>
  );
};
