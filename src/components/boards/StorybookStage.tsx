import React, { useEffect, useRef, useState } from 'react';
import type { MapAmbientGlow, MapSceneConfig } from '../../config/boardMap';

export interface LanternGlowPoint {
  x: number; // % of stage
  y: number; // % of stage
  size?: number; // px diameter
  delaySec?: number;
  tone?: 'lantern' | 'arch';
}

export interface StageFocusTarget {
  x: number; // 0..100 stage %
  y: number; // 0..100 stage %
  side: 'left' | 'right'; // desktop side where mascot + active tile are framed
}

export interface StageFollowTarget {
  x: number; // 0..100 stage %
  y: number; // 0..100 stage %
}

export type StageCameraMode = 'follow' | 'overview';

interface StorybookStageProps {
  /** Single backdrop image (used by Roleplay scenes) */
  backdropSrc?: string;
  backdropAlt?: string;
  /** Modular stitched horizontal scenes (used by Panoramic Trail) */
  scenes?: MapSceneConfig[];
  fallbackGradient: string;
  lanterns?: (LanternGlowPoint | MapAmbientGlow)[];
  focusTarget?: StageFocusTarget | null;
  zoneTarget?: StageFollowTarget | null;
  followTarget?: StageFollowTarget | null;
  cameraMode?: StageCameraMode;
  atmosphereVariant?: 'panoramic' | 'indoor';
  resetCameraSignal: number;
  children: React.ReactNode;
}

/**
 * Full-bleed 100vw x 100vh Panoramic 3D Toy Diorama Stage.
 * - Supports 1 or more stitched horizontal scenes (`scenes`) for seamless multi-board expansion.
 * - Smooth horizontal auto-follow camera (`~1.35x` immersive default, `1.0x` overview, `1.45x` exercise focus).
 * - Free horizontal drag with gentle inertial coast + soft edge clamping.
 * - Clean, restrained parallax (`pointer-events: none`): 2 soft translucent clouds at `1.15x`
 *   plus warm ambient glow on the lighthouse lantern and golden arch.
 */
export const StorybookStage: React.FC<StorybookStageProps> = ({
  backdropSrc = '',
  backdropAlt = '',
  scenes,
  fallbackGradient,
  lanterns = [],
  focusTarget = null,
  zoneTarget = null,
  followTarget = null,
  cameraMode = 'overview',
  atmosphereVariant = 'indoor',
  resetCameraSignal,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ w: 1440, h: 810 });
  const [failedSrcs, setFailedSrcs] = useState<Record<string, boolean>>({});

  // Smooth pan & zoom camera state
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    vx: number;
    vy: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });

  // Subtle GPU mouse parallax lerp (zero React re-renders per frame)
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const pointerCurrentRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setViewport({
        w: el.clientWidth || window.innerWidth,
        h: el.clientHeight || window.innerHeight,
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      el.style.setProperty('--mx', '0');
      el.style.setProperty('--my', '0');
      return;
    }

    let rafId = 0;
    const tick = () => {
      const target = pointerTargetRef.current;
      const cur = pointerCurrentRef.current;
      cur.x += (target.x - cur.x) * 0.065;
      cur.y += (target.y - cur.y) * 0.065;
      if (Math.abs(target.x - cur.x) < 0.0005) cur.x = target.x;
      if (Math.abs(target.y - cur.y) < 0.0005) cur.y = target.y;

      el.style.setProperty('--mx', cur.x.toFixed(4));
      el.style.setProperty('--my', cur.y.toFixed(4));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Compute cover stage dimensions (supports 1 or N stitched 16:9 horizontal scenes)
  const sceneList = scenes && scenes.length > 0 ? scenes : null;
  const singleAspect = sceneList ? sceneList[0].aspectRatio : 16 / 9;
  const sceneCount = sceneList ? sceneList.length : 1;
  const singleSceneW = Math.max(viewport.w, viewport.h * singleAspect);
  const stageH = singleSceneW / singleAspect;
  const stageW = singleSceneW * sceneCount;

  const clampPan = (nx: number, ny: number, z: number, extraAllowance = 0) => {
    const maxPanX = Math.max(0, (stageW * z - viewport.w) / 2) + extraAllowance;
    const maxPanY = Math.max(0, (stageH * z - viewport.h) / 2) + extraAllowance;
    return {
      x: Math.max(-maxPanX, Math.min(maxPanX, nx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, ny)),
    };
  };

  // Smart Horizontal Panoramic Camera Controller:
  // 1) Active exercise card open -> 1.45x framed cleanly beside ChallengePanel
  // 2) Minimap zone clicked -> 1.35x smooth horizontal glide to that landmark zone
  // 3) Auto-Follow turn mode (default) -> 1.35x smooth horizontal glide tracking active pawn
  // 4) Overview mode -> 1.0x full panoramic view
  useEffect(() => {
    const isDesktop = viewport.w >= 768;

    if (focusTarget) {
      const targetZoom = isDesktop ? 1.45 : 1.26;
      const targetScreenX = isDesktop
        ? focusTarget.side === 'left'
          ? viewport.w * 0.28
          : viewport.w * 0.72
        : viewport.w * 0.5;
      const targetScreenY = isDesktop ? viewport.h * 0.54 : viewport.h * 0.3;

      const localX = (focusTarget.x / 100 - 0.5) * stageW;
      const localY = (focusTarget.y / 100 - 0.5) * stageH;

      const desiredPanX = targetScreenX - viewport.w / 2 - localX * targetZoom;
      const desiredPanY = targetScreenY - viewport.h / 2 - localY * targetZoom;

      setZoom(targetZoom);
      setPan(clampPan(desiredPanX, desiredPanY, targetZoom, 0));
      return;
    }

    if (zoneTarget) {
      const targetZoom = isDesktop ? 1.35 : 1.22;
      const localX = (zoneTarget.x / 100 - 0.5) * stageW;
      const localY = (zoneTarget.y / 100 - 0.5) * stageH;

      const desiredPanX = -localX * targetZoom;
      const desiredPanY = viewport.h * 0.02 - localY * targetZoom;

      setZoom(targetZoom);
      setPan(clampPan(desiredPanX, desiredPanY, targetZoom, 0));
      return;
    }

    if (cameraMode === 'follow' && followTarget) {
      const targetZoom = isDesktop ? 1.35 : 1.22;
      const localX = (followTarget.x / 100 - 0.5) * stageW;
      const localY = (followTarget.y / 100 - 0.5) * stageH;

      // Slight vertical lift so the standing mascot and scenery landmarks above the road stay richly framed
      const desiredPanX = -localX * targetZoom;
      const desiredPanY = viewport.h * 0.04 - localY * targetZoom;

      setZoom(targetZoom);
      setPan(clampPan(desiredPanX, desiredPanY, targetZoom, 0));
      return;
    }

    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    focusTarget?.x,
    focusTarget?.y,
    focusTarget?.side,
    Boolean(focusTarget),
    zoneTarget?.x,
    zoneTarget?.y,
    Boolean(zoneTarget),
    cameraMode,
    followTarget?.x,
    followTarget?.y,
    viewport.w,
    viewport.h,
  ]);

  // Reset camera smoothly when R is pressed or "Ver mapa inteiro" is triggered
  useEffect(() => {
    if (resetCameraSignal === 0) return;
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
  }, [resetCameraSignal]);

  const handleWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.93;
    setZoom((prev) => {
      const next = Math.max(1.0, Math.min(1.85, Number((prev * factor).toFixed(3))));
      setPan((p) => clampPan(p.x, p.y, next, 0));
      return next;
    });
  };

  const handlePointerDown: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if ((e.target as HTMLElement).closest('button, input, [data-no-stage-drag="true"]')) return;
    const now = performance.now();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      vx: 0,
      vy: 0,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    // Update subtle GPU mouse parallax target
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      pointerTargetRef.current = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
    }

    if (!dragRef.current.active) return;
    const now = performance.now();
    const dt = Math.max(8, now - dragRef.current.lastTime);
    const instantVx = (e.clientX - dragRef.current.lastX) / dt;
    const instantVy = (e.clientY - dragRef.current.lastY) / dt;
    dragRef.current.vx = dragRef.current.vx * 0.55 + instantVx * 0.45;
    dragRef.current.vy = dragRef.current.vy * 0.55 + instantVy * 0.45;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    dragRef.current.lastTime = now;

    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    // Allow subtle rubber-band overscroll of 24px while dragging, snapped softly on release
    setPan(clampPan(dragRef.current.origPanX + dx, dragRef.current.origPanY + dy, zoom, 24));
  };

  const handlePointerUp: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (!dragRef.current.active) return;
    const { vx, vy } = dragRef.current;
    dragRef.current.active = false;
    setDragging(false);

    // Gentle inertial horizontal/vertical glide clamped cleanly to board edges
    const coastX = Math.max(-160, Math.min(160, vx * 125));
    const coastY = Math.max(-100, Math.min(100, vy * 90));
    setPan((cur) => clampPan(cur.x + coastX, cur.y + coastY, zoom, 0));

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave: React.PointerEventHandler<HTMLDivElement> = () => {
    pointerTargetRef.current = { x: 0, y: 0 };
  };

  const isPanoramic = atmosphereVariant === 'panoramic';
  const parallaxDamping = focusTarget ? 0.25 : 1.0;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      style={
        {
          background: fallbackGradient,
          '--mx': '0',
          '--my': '0',
        } as React.CSSProperties
      }
      className={`relative w-full h-full overflow-hidden select-none touch-none ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
    >
      {/* BASE PANORAMIC STAGE PLANE (1.0x — Stitched Scenes + Ceramic Tiles + 3D Mascots) */}
      <div
        data-stage-plane="true"
        style={{
          width: `${stageW}px`,
          height: `${stageH}px`,
          transform: `translate(-50%, -50%) translate3d(calc(${pan.x.toFixed(1)}px + var(--mx) * ${(-7 * parallaxDamping).toFixed(1)}px), calc(${pan.y.toFixed(1)}px + var(--my) * ${(-4 * parallaxDamping).toFixed(1)}px), 0) scale(${zoom})`,
          transition: dragging
            ? 'none'
            : 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="absolute left-1/2 top-1/2 z-[2] will-change-transform"
      >
        {/* Modular Panoramic Diorama Backdrops (1 or N scenes stitched side-by-side) */}
        {sceneList ? (
          <div className="absolute inset-0 flex w-full h-full pointer-events-none">
            {sceneList.map((scene) => {
              const failed = Boolean(failedSrcs[scene.imageSrc]);
              return (
                <div key={scene.id} className="relative flex-1 h-full overflow-hidden">
                  {!failed ? (
                    <img
                      src={scene.imageSrc}
                      alt={scene.imageAlt}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() =>
                        setFailedSrcs((prev) => ({ ...prev, [scene.imageSrc]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full"
                      style={{ background: scene.fallbackGradient }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : !failedSrcs[backdropSrc] && backdropSrc ? (
          <img
            src={backdropSrc}
            alt={backdropAlt}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setFailedSrcs((prev) => ({ ...prev, [backdropSrc]: true }))}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <div
            className="absolute inset-0 w-full h-full"
            style={{ background: fallbackGradient }}
          />
        )}

        {/* Subtle Warm Ambient Glow Points (Lighthouse Lantern + Golden Arch) */}
        {lanterns.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden z-[5]"
          >
            {lanterns.map((glow, idx) => {
              const isArch = glow.tone === 'arch';
              return (
                <div
                  key={idx}
                  style={{
                    left: `${glow.x}%`,
                    top: `${glow.y}%`,
                    width: `${glow.size ?? 64}px`,
                    height: `${glow.size ?? 64}px`,
                    animationDelay: `${glow.delaySec ?? idx * 0.9}s`,
                  }}
                  className={`storybook-lantern-pulse absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    isArch
                      ? 'bg-[radial-gradient(circle,rgba(254,240,138,0.68)_0%,rgba(251,191,36,0.26)_46%,transparent_72%)]'
                      : 'bg-[radial-gradient(circle,rgba(255,224,130,0.64)_0%,rgba(251,146,60,0.2)_45%,transparent_72%)]'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Interactive Ceramic Tiles & Collectible 3D Mascots */}
        {children}

        {/* Warm Soft Spotlight Halo Around Active Focused Tile/Mascot When Exercise Opens */}
        {focusTarget && (
          <div
            aria-hidden="true"
            style={{
              left: `${focusTarget.x}%`,
              top: `${focusTarget.y}%`,
            }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[150px] h-[150px] rounded-full z-[9] bg-[radial-gradient(circle,rgba(254,240,138,0.52)_0%,rgba(251,191,36,0.18)_46%,transparent_72%)] animate-pulse"
          />
        )}
      </div>

      {/* CLEAN PARALLAX CLOUD LAYER (1.15x, pointer-events: none — ONLY 2 soft clouds in upper sky) */}
      {isPanoramic && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(calc(${(pan.x * 1.15).toFixed(1)}px + var(--mx) * ${(-18 * parallaxDamping).toFixed(1)}px), calc(${(pan.y * 1.15).toFixed(1)}px + var(--my) * ${(-10 * parallaxDamping).toFixed(1)}px), 0)`,
            transition: dragging
              ? 'none'
              : 'transform 640ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="pointer-events-none absolute -inset-[4%] z-[6] overflow-hidden will-change-transform"
        >
          {/* Cloud 1 — soft puffy translucent cloud drifting across top-left sky */}
          <div
            className="fg-cloud-glide absolute top-[8%] left-0 opacity-[0.30] blur-[1px]"
            style={{ animationDuration: '58s', animationDelay: '-14s' }}
          >
            <svg width="210" height="64" viewBox="0 0 210 64" fill="none">
              <path
                d="M30 50 C14 50 8 39 16 29 C23 21 35 20 46 23 C56 10 82 6 102 14 C118 6 146 9 158 22 C176 20 194 29 192 42 C191 47 184 50 176 50 Z"
                fill="#FFFDF8"
              />
            </svg>
          </div>

          {/* Cloud 2 — second gentle cloud higher right, never crossing the road */}
          <div
            className="fg-cloud-glide absolute top-[14%] left-0 opacity-[0.26] blur-[1.5px]"
            style={{ animationDuration: '72s', animationDelay: '-44s' }}
          >
            <svg width="176" height="54" viewBox="0 0 176 54" fill="none">
              <path
                d="M24 44 C11 44 6 35 13 26 C19 19 30 18 40 20 C49 9 72 6 89 13 C104 6 128 10 138 21 C154 20 166 28 164 38 C163 42 157 44 150 44 Z"
                fill="#FFFBF2"
              />
            </svg>
          </div>
        </div>
      )}

      {/* Soft Warm Vignette Scrim During Exercise Focus */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[12] transition-opacity duration-500 ${
          focusTarget ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 48%, rgba(38, 28, 16, 0.2) 100%)',
        }}
      />
    </div>
  );
};
