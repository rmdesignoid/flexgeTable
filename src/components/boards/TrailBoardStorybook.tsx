import React, { useMemo, useRef, useState } from 'react';
import type { BoardData, ParticipantData, PlacedProp, PropTypeId, TrailTile } from '../../types';
import {
  StorybookStage,
  type StageCameraMode,
  type StageFocusTarget,
  type StageFollowTarget,
} from './StorybookStage';
import { StorybookMascot, type Waypoint2D } from './StorybookMascot';
import { BoardPropsLayer } from './BoardPropsLayer';
import {
  getPanoramicFocusSide,
  getPanoramicZoneForTile,
  getScenarioWorld,
  resolveTileCoord,
} from '../../config/boardMaps';
import type { CollectibleMascotId, ExtractedMascotAssets } from '../../lib/mascotSprites';
import type { TtsAccent } from '../../lib/audio';

interface TrailBoardStorybookProps {
  board: BoardData;
  participants: ParticipantData[];
  activeTurnUid: string;
  selectedTileId: string;
  isFocusActive: boolean;
  cameraMode: StageCameraMode;
  zoneTarget: StageFollowTarget | null;
  resetCameraSignal: number;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  propSprites?: Partial<Record<PropTypeId, string>>;
  accent?: TtsAccent;
  onSelectTile: (tile: TrailTile) => void;
  isEditMode?: boolean;
  editingTileIdx?: number;
  selectedPropId?: string | null;
  onSelectEditTile?: (tileIdx: number) => void;
  onUpdateTilePosition?: (tileIdx: number, x: number, y: number) => void;
  onSelectProp?: (propId: string | null) => void;
  onUpdateProp?: (propId: string, updates: Partial<PlacedProp>) => void;
  onDeleteProp?: (propId: string) => void;
}

export { getPanoramicFocusSide as getTrailFocusSide };

interface CeramicTileStyle {
  displayLabel: string;
  cornerIcon: string;
  surfaceGradient: string;
  lipColor: string;
  textColor: string;
  cornerIconColor: string;
  isFinish: boolean;
}

/**
 * Handmade 3D ceramic tile styling harmonized with the 3D Toy Diorama palette.
 * - Standard tiles: warm cream/ivory (#F6EFE2) with thick #D8C9B0 lip and warm brown (#6B5340) numeral.
 * - Special tiles: muted harmonious pastel ceramic tones + discreet corner micro-icon (zero neon).
 */
function getCeramicTileStyle(tile: TrailTile, idx: number, total: number): CeramicTileStyle {
  const isStart = idx === 0 || tile.type === 'start';
  const isFinish = idx === total - 1 || tile.type === 'finish';

  if (isFinish) {
    return {
      displayLabel: '★',
      cornerIcon: '',
      surfaceGradient: 'linear-gradient(180deg, #FEF5C3 0%, #F7D86A 56%, #E8BC3D 100%)',
      lipColor: '#B8891E',
      textColor: '#694008',
      cornerIconColor: '#694008',
      isFinish: true,
    };
  }

  if (isStart) {
    return {
      displayLabel: 'GO',
      cornerIcon: '⚓',
      surfaceGradient: 'linear-gradient(180deg, #F6FAF5 0%, #E7F2E7 55%, #D7E8D8 100%)',
      lipColor: '#AAC5AD',
      textColor: '#3B5C43',
      cornerIconColor: '#4A7354',
      isFinish: false,
    };
  }

  if (tile.type === 'advance') {
    return {
      displayLabel: String(idx),
      cornerIcon: '↗',
      surfaceGradient: 'linear-gradient(180deg, #F2F9F9 0%, #E1F1F2 55%, #CFE6E8 100%)',
      lipColor: '#9CC1C6',
      textColor: '#2B5B63',
      cornerIconColor: '#2B6E78',
      isFinish: false,
    };
  }

  if (tile.type === 'surprise' || tile.type === 'bonus') {
    return {
      displayLabel: String(idx),
      cornerIcon: '★',
      surfaceGradient: 'linear-gradient(180deg, #FDF9EC 0%, #F7EBD0 55%, #EEDCB4 100%)',
      lipColor: '#CEB176',
      textColor: '#6E4F1D',
      cornerIconColor: '#B7791F',
      isFinish: false,
    };
  }

  if (tile.type === 'back') {
    return {
      displayLabel: String(idx),
      cornerIcon: '↺',
      surfaceGradient: 'linear-gradient(180deg, #FCF4F0 0%, #F5E4DC 55%, #EAD2C7 100%)',
      lipColor: '#C8A190',
      textColor: '#754434',
      cornerIconColor: '#A25740',
      isFinish: false,
    };
  }

  // Signature handmade warm cream ceramic tile (#F6EFE2 / #D8C9B0 / #6B5340)
  return {
    displayLabel: String(idx),
    cornerIcon: '',
    surfaceGradient: 'linear-gradient(180deg, #FAF5EC 0%, #F6EFE2 56%, #ECE2CF 100%)',
    lipColor: '#D8C9B0',
    textColor: '#6B5340',
    cornerIconColor: '#8B7058',
    isFinish: false,
  };
}

export const TrailBoardStorybook: React.FC<TrailBoardStorybookProps> = ({
  board,
  participants,
  activeTurnUid,
  selectedTileId,
  isFocusActive,
  cameraMode,
  zoneTarget,
  resetCameraSignal,
  sprites,
  propSprites = {},
  accent = 'en-US',
  onSelectTile,
  isEditMode = false,
  editingTileIdx = 0,
  selectedPropId = null,
  onSelectEditTile,
  onUpdateTilePosition,
  onSelectProp,
  onUpdateProp,
  onDeleteProp,
}) => {
  const tiles = board.tiles;
  const activeWorld = useMemo(
    () => getScenarioWorld(board.selectedMapId),
    [board.selectedMapId]
  );
  const placedProps = board.placedProps || [];

  const [dragPreview, setDragPreview] = useState<{ idx: number; x: number; y: number } | null>(null);
  const tileDragRef = useRef<{
    active: boolean;
    moved: boolean;
    tileIdx: number;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    planeRect: DOMRect | null;
    latestX: number;
    latestY: number;
  }>({
    active: false,
    moved: false,
    tileIdx: -1,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    planeRect: null,
    latestX: 0,
    latestY: 0,
  });

  // Map board tiles cleanly onto custom coordinates (if edited) or the selected scenario's flat road
  const waypoints: Waypoint2D[] = useMemo(
    () =>
      tiles.map((tile, idx) => {
        if (dragPreview && dragPreview.idx === idx) {
          return { x: dragPreview.x, y: dragPreview.y };
        }
        return resolveTileCoord(tile, idx, tiles.length, activeWorld);
      }),
    [tiles, dragPreview, activeWorld]
  );

  const activePlayer = participants.find((p) => p.uid === activeTurnUid) || participants[0];
  const activePlayerTileIdx = Math.max(
    0,
    Math.min(waypoints.length - 1, activePlayer?.trailTileIndex ?? 0)
  );

  const activePlayerWaypoint: StageFollowTarget | null = useMemo(() => {
    const pt = waypoints[activePlayerTileIdx];
    return pt ? { x: pt.x, y: pt.y } : null;
  }, [waypoints, activePlayerTileIdx]);

  // Smooth camera focus when a tile challenge popover is open
  const focusTarget: StageFocusTarget | null = useMemo(() => {
    if (!isFocusActive || !selectedTileId) return null;
    const idx = tiles.findIndex((t) => t.id === selectedTileId);
    if (idx < 0) return null;
    const pt = waypoints[idx];
    if (!pt) return null;
    return {
      x: pt.x,
      y: pt.y,
      side: getPanoramicFocusSide(idx, tiles.length, pt.x, activeWorld),
    };
  }, [isFocusActive, selectedTileId, tiles, waypoints, activeWorld]);

  const handleTilePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    idx: number,
    pt: Waypoint2D
  ) => {
    if (!isEditMode) return;
    e.stopPropagation();
    const planeEl = e.currentTarget.closest('[data-stage-plane="true"]') as HTMLElement | null;
    const rect = planeEl ? planeEl.getBoundingClientRect() : null;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    tileDragRef.current = {
      active: true,
      moved: false,
      tileIdx: idx,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      planeRect: rect,
      latestX: pt.x,
      latestY: pt.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTilePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = tileDragRef.current;
    if (!isEditMode || !state.active || state.pointerId !== e.pointerId || !state.planeRect) {
      return;
    }
    e.stopPropagation();

    const dist = Math.hypot(e.clientX - state.startClientX, e.clientY - state.startClientY);
    if (!state.moved && dist < 4) return;
    state.moved = true;

    const rawX = ((e.clientX - state.planeRect.left) / state.planeRect.width) * 100;
    const rawY = ((e.clientY - state.planeRect.top) / state.planeRect.height) * 100;
    const clampedX = Math.max(4, Math.min(96, Number(rawX.toFixed(2))));
    const clampedY = Math.max(14, Math.min(86, Number(rawY.toFixed(2))));

    state.latestX = clampedX;
    state.latestY = clampedY;
    setDragPreview({ idx: state.tileIdx, x: clampedX, y: clampedY });
  };

  const handleTilePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = tileDragRef.current;
    if (!isEditMode || !state.active || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const { moved, tileIdx, latestX, latestY } = state;
    state.active = false;
    state.planeRect = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    setDragPreview(null);
    onSelectEditTile?.(tileIdx);
    if (moved) {
      onUpdateTilePosition?.(tileIdx, latestX, latestY);
    }
  };

  return (
    <StorybookStage
      scenes={activeWorld.scenes}
      fallbackGradient={
        activeWorld.scenes[0]?.fallbackGradient ||
        'linear-gradient(160deg, #5EB7C2 0%, #7CCAC8 52%, #449BAE 100%)'
      }
      lanterns={activeWorld.ambientGlows}
      focusTarget={focusTarget}
      zoneTarget={zoneTarget}
      followTarget={isEditMode ? null : activePlayerWaypoint}
      cameraMode={cameraMode}
      atmosphereVariant="panoramic"
      resetCameraSignal={resetCameraSignal}
    >
      {/* 18 Handmade 3D Ceramic Stepping Tiles Following the Selected Scenario's Flat Road */}
      {tiles.map((tile, idx) => {
        const pt = waypoints[idx];
        const isSelected = !isEditMode && selectedTileId === tile.id;
        const isEditActive = isEditMode && editingTileIdx === idx;
        const isDraggingThis = isEditMode && dragPreview?.idx === idx;
        const ceramic = getCeramicTileStyle(tile, idx, tiles.length);
        const zone = getPanoramicZoneForTile(idx, tiles.length, activeWorld);
        const hasActiveTurnPawn = participants.some(
          (p) => p.uid === activeTurnUid && p.trailTileIndex === idx
        );

        const baseShadow = ceramic.isFinish
          ? `0 5px 0 ${ceramic.lipColor}, 0 0 18px rgba(251, 191, 36, 0.55), 0 9px 16px rgba(72, 48, 12, 0.3), inset 0 1.5px 0 rgba(255, 254, 240, 0.9)`
          : `0 5px 0 ${ceramic.lipColor}, 0 8px 14px rgba(62, 45, 24, 0.24), inset 0 1.5px 0 rgba(255, 254, 248, 0.88)`;

        const selectedShadow = `0 0 0 3.5px rgba(245, 158, 11, 0.95), 0 6px 0 ${ceramic.lipColor}, 0 14px 22px rgba(45, 30, 12, 0.36), inset 0 1.5px 0 rgba(255, 254, 248, 0.92)`;

        return (
          <button
            key={tile.id}
            type="button"
            onPointerDown={(e) => handleTilePointerDown(e, idx, pt)}
            onPointerMove={handleTilePointerMove}
            onPointerUp={handleTilePointerEnd}
            onPointerCancel={handleTilePointerEnd}
            onClick={(e) => {
              e.stopPropagation();
              if (isEditMode) return;
              onSelectTile(tile);
            }}
            title={
              isEditMode
                ? `Arraste para mover ${idx === 0 ? 'GO' : ceramic.isFinish ? 'FIN' : `Casa ${idx}`} ou clique para editar`
                : `${idx === 0 ? 'GO' : ceramic.isFinish ? 'FIN' : `Casa ${idx}`} · ${zone.name} · ${tile.category}`
            }
            aria-label={`${idx === 0 ? 'Início GO' : ceramic.isFinish ? 'Chegada Arco Dourado' : `Casa ${idx}`}, zona ${zone.name}: ${tile.category}`}
            style={{
              left: `${pt.x}%`,
              top: `${pt.y}%`,
              zIndex: isDraggingThis
                ? 40
                : isSelected || isEditActive
                  ? 22
                  : 12 + Math.round(pt.y * 0.1),
              background: ceramic.surfaceGradient,
              color: ceramic.textColor,
              transform: `translate(-50%, -50%) perspective(480px) rotateX(26deg) ${
                isDraggingThis
                  ? 'translateY(-6px) scale(1.18)'
                  : isSelected || isEditActive
                    ? 'translateY(-4px) scale(1.14)'
                    : ''
              }`,
              boxShadow: isSelected || isEditActive || isDraggingThis ? selectedShadow : baseShadow,
            }}
            className={`storybook-stone-tile absolute w-[3.65%] min-w-[38px] max-w-[56px] h-[4.5%] min-h-[34px] max-h-[46px] rounded-[13px] border flex items-center justify-center focus-visible:outline-none ${
              isDraggingThis
                ? 'cursor-grabbing border-[#F59E0B] transition-none'
                : isEditMode
                  ? 'cursor-grab border-dashed border-[#D97706]/85 transition-transform duration-150'
                  : 'cursor-pointer border-[#FFFDF8]/90 transition-all duration-200'
            } ${hasActiveTurnPawn && !isSelected && !isEditMode ? 'ring-2 ring-[#F59E0B]/85' : ''}`}
          >
            {/* Discreet Corner Micro-Icon on Special Ceramic Tiles */}
            {ceramic.cornerIcon && (
              <span
                aria-hidden="true"
                style={{ color: ceramic.cornerIconColor }}
                className="pointer-events-none absolute top-[3px] right-[4px] text-[8px] sm:text-[9px] font-bold leading-none opacity-85"
              >
                {ceramic.cornerIcon}
              </span>
            )}

            <span
              className={`font-display font-extrabold tracking-tight tabular-nums leading-none ${
                ceramic.isFinish
                  ? 'text-[17px] sm:text-[20px]'
                  : idx === 0
                    ? 'text-[11px] sm:text-[13px] tracking-normal'
                    : 'text-[13px] sm:text-[15px]'
              }`}
              style={{
                textShadow: '0 1px 0 rgba(255, 253, 248, 0.9)',
              }}
            >
              {ceramic.displayLabel}
            </span>
          </button>
        );
      })}

      {/* Teacher-Placed 3D Toy Diorama Props (Y-Sorted with Mascots) */}
      <BoardPropsLayer
        propsList={placedProps}
        propSprites={propSprites}
        isEditMode={isEditMode}
        selectedPropId={selectedPropId}
        accent={accent}
        onSelectProp={(id) => onSelectProp?.(id)}
        onUpdateProp={(id, updates) => onUpdateProp?.(id, updates)}
        onDeleteProp={(id) => onDeleteProp?.(id)}
      />

      {/* Collectible 3D Storybook Mascots (Hidden cleanly during Edit Mode; smoothly reappear on updated coordinates) */}
      <div className={isEditMode ? 'pointer-events-none' : ''}>
        {participants.map((p) => {
          const tileIdx = Math.max(0, Math.min(tiles.length - 1, p.trailTileIndex));
          const sameTile = participants.filter(
            (o) => Math.max(0, Math.min(tiles.length - 1, o.trailTileIndex)) === tileIdx
          );
          const localIdx = sameTile.findIndex((o) => o.uid === p.uid);

          let slotOffset = { dx: 0, dy: 0 };
          if (sameTile.length > 1) {
            const spread = 2.15;
            const centered = localIdx - (sameTile.length - 1) / 2;
            slotOffset = {
              dx: centered * spread,
              dy: localIdx % 2 === 0 ? -0.35 : 0.45,
            };
          }

          return (
            <StorybookMascot
              key={p.uid}
              participant={p}
              waypoints={waypoints}
              targetIndex={tileIdx}
              slotOffset={slotOffset}
              isTurn={p.uid === activeTurnUid}
              sprites={sprites}
              sizeClass="w-[5.6%] min-w-[54px] max-w-[86px]"
              hidden={isEditMode}
              onClick={() => {
                if (isEditMode) return;
                const t = tiles[tileIdx];
                if (t) onSelectTile(t);
              }}
            />
          );
        })}
      </div>
    </StorybookStage>
  );
};
