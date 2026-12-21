import React, { useMemo, useState } from 'react';
import type { BoardData, ParticipantData, RoleplayHotspot } from '../../types';
import {
  StorybookStage,
  type LanternGlowPoint,
  type StageFocusTarget,
} from './StorybookStage';
import { StorybookMascot, type Waypoint2D } from './StorybookMascot';
import type { CollectibleMascotId, ExtractedMascotAssets } from '../../lib/mascotSprites';
import cafeBackdrop from '../../assets/images/storybook_cafe_diorama_1797684174749.jpg';
import airportBackdrop from '../../assets/images/storybook_airport_diorama_1797684174256.jpg';

interface RoleplayBoardStorybookProps {
  board: BoardData;
  participants: ParticipantData[];
  activeTurnUid: string;
  selectedHotspotId: string;
  isFocusActive: boolean;
  resetCameraSignal: number;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onSelectHotspot: (hotspot: RoleplayHotspot, spotIndex: number) => void;
}

const CAFE_STATION_COORDS: Record<string, Waypoint2D> = {
  'coffee-counter': { x: 41.5, y: 66.2 },
  'coffee-pastry': { x: 54.0, y: 57.5 },
  'coffee-table': { x: 64.2, y: 62.6 },
  'coffee-pickup': { x: 51.2, y: 74.2 },
};

const AIRPORT_STATION_COORDS: Record<string, Waypoint2D> = {
  'air-checkin': { x: 37.8, y: 64.2 },
  'air-security': { x: 45.6, y: 50.8 },
  'air-gate': { x: 61.2, y: 59.8 },
  'air-customs': { x: 51.5, y: 73.2 },
};

const FALLBACK_STATION_COORDS: Waypoint2D[] = [
  { x: 40, y: 64 },
  { x: 52, y: 55 },
  { x: 62, y: 62 },
  { x: 51, y: 74 },
];

export function getRoleplayFocusSide(board: BoardData | null, hotspotId: string): 'left' | 'right' {
  if (!board) return 'left';
  const coordsMap = board.theme === 'airport' ? AIRPORT_STATION_COORDS : CAFE_STATION_COORDS;
  const idx = board.hotspots.findIndex((h) => h.id === hotspotId);
  const pt =
    coordsMap[hotspotId] || FALLBACK_STATION_COORDS[Math.max(0, idx) % FALLBACK_STATION_COORDS.length];
  return pt.x > 52 ? 'right' : 'left';
}

const CAFE_LAMPS: LanternGlowPoint[] = [
  { x: 28.9, y: 35.6, size: 60, delaySec: 0 },
  { x: 47.5, y: 27.9, size: 58, delaySec: 0.8 },
  { x: 53.4, y: 23.6, size: 56, delaySec: 1.5 },
  { x: 65.1, y: 30.8, size: 62, delaySec: 2.1 },
];

const AIRPORT_LAMPS: LanternGlowPoint[] = [
  { x: 58.0, y: 40.0, size: 90, delaySec: 0.4 },
  { x: 34.5, y: 46.0, size: 64, delaySec: 1.3 },
];

export const RoleplayBoardStorybook: React.FC<RoleplayBoardStorybookProps> = ({
  board,
  participants,
  activeTurnUid,
  selectedHotspotId,
  isFocusActive,
  resetCameraSignal,
  sprites,
  onSelectHotspot,
}) => {
  const [hoveredSpotId, setHoveredSpotId] = useState<string>('');
  const isAirport = board.theme === 'airport';
  const coordsMap = isAirport ? AIRPORT_STATION_COORDS : CAFE_STATION_COORDS;

  const waypoints: Waypoint2D[] = useMemo(
    () =>
      board.hotspots.map(
        (spot, idx) =>
          coordsMap[spot.id] || FALLBACK_STATION_COORDS[idx % FALLBACK_STATION_COORDS.length]
      ),
    [board.hotspots, coordsMap]
  );

  const focusTarget: StageFocusTarget | null = useMemo(() => {
    if (!isFocusActive || !selectedHotspotId) return null;
    const idx = board.hotspots.findIndex((h) => h.id === selectedHotspotId);
    if (idx < 0) return null;
    const pt = waypoints[idx];
    if (!pt) return null;
    return {
      x: pt.x,
      y: pt.y,
      side: pt.x > 52 ? 'right' : 'left',
    };
  }, [isFocusActive, selectedHotspotId, board.hotspots, waypoints]);

  return (
    <StorybookStage
      backdropSrc={isAirport ? airportBackdrop : cafeBackdrop}
      backdropAlt={
        isAirport
          ? 'Diorama ilustrado Golden Hour do portão de aeroporto'
          : 'Diorama ilustrado Golden Hour da cafeteria britânica'
      }
      fallbackGradient="linear-gradient(155deg, #F5CB9B 0%, #7BB8BD 48%, #3B7C95 100%)"
      lanterns={isAirport ? AIRPORT_LAMPS : CAFE_LAMPS}
      focusTarget={focusTarget}
      resetCameraSignal={resetCameraSignal}
    >
      {/* 4 Recessed Ceramic/Brass Floor Medallions */}
      {board.hotspots.map((spot, idx) => {
        const pt = waypoints[idx];
        const isSelected = selectedHotspotId === spot.id;
        const isHovered = hoveredSpotId === spot.id;

        return (
          <div
            key={spot.id}
            style={{
              left: `${pt.x}%`,
              top: `${pt.y}%`,
              zIndex: isSelected || isHovered ? 19 : 12,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectHotspot(spot, idx);
              }}
              onMouseEnter={() => setHoveredSpotId(spot.id)}
              onMouseLeave={() => setHoveredSpotId((cur) => (cur === spot.id ? '' : cur))}
              aria-label={`Estação ${idx + 1}: ${spot.title}`}
              style={{
                transform: `perspective(420px) rotateX(44deg) ${
                  isSelected ? 'translateY(-4px) scale(1.12)' : isHovered ? 'translateY(-2px) scale(1.07)' : ''
                }`,
                boxShadow: isSelected
                  ? '0 0 0 3px rgba(245, 158, 11, 0.95), 0 5px 0 #92400E, 0 12px 20px rgba(34, 21, 6, 0.36)'
                  : '0 4px 0 #8F6B35, 0 7px 14px rgba(34, 21, 6, 0.28)',
              }}
              className={`w-12 h-11 sm:w-14 sm:h-12 rounded-full border-2 flex items-center justify-center cursor-pointer transition-all duration-150 focus-visible:outline-none ${
                isSelected
                  ? 'bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706] border-[#FFFBEB] text-[#451A03]'
                  : 'bg-gradient-to-b from-[#FFF9EB] via-[#EFE0BE] to-[#D5BC8B] border-[#FFFDF7] text-[#4A351E]'
              }`}
            >
              <span className="font-display text-base sm:text-lg font-extrabold tabular-nums">
                {idx + 1}
              </span>
            </button>

            {/* Clean Station Name Label on Hover or Active Selection */}
            {(isHovered || isSelected) && (
              <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-1.5 whitespace-nowrap rounded-full bg-[#FFFBF2]/95 border border-[#E5D4BA] px-3 py-1 text-[11px] font-bold text-[#2B2118] shadow-md">
                {idx + 1}. {spot.title}
              </div>
            )}
          </div>
        );
      })}

      {/* Collectible Storybook Mascots Moving Between Stations */}
      {participants.map((p) => {
        const spotIdx = p.roleplaySpotIndex % Math.max(1, board.hotspots.length);
        const sameSpot = participants.filter(
          (o) => o.roleplaySpotIndex % Math.max(1, board.hotspots.length) === spotIdx
        );
        const localIdx = sameSpot.findIndex((o) => o.uid === p.uid);

        let slotOffset = { dx: 0, dy: 0 };
        if (sameSpot.length > 1) {
          const centered = localIdx - (sameSpot.length - 1) / 2;
          slotOffset = { dx: centered * 2.8, dy: localIdx % 2 === 0 ? -0.6 : 0.6 };
        }

        return (
          <StorybookMascot
            key={p.uid}
            participant={p}
            waypoints={waypoints}
            targetIndex={spotIdx}
            slotOffset={slotOffset}
            isTurn={p.uid === activeTurnUid}
            sprites={sprites}
            sizeClass="w-[7.2%] min-w-[64px] max-w-[106px]"
            onClick={() => {
              const spot = board.hotspots[spotIdx];
              if (spot) onSelectHotspot(spot, spotIdx);
            }}
          />
        );
      })}
    </StorybookStage>
  );
};
