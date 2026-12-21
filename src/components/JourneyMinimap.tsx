import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Users } from 'lucide-react';
import type { ParticipantData } from '../types';
import type { MapSceneZone } from '../config/boardMap';
import {
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';

interface JourneyMinimapProps {
  zones: MapSceneZone[];
  totalTiles: number;
  participants: ParticipantData[];
  activeTurnUid: string;
  isTeacher: boolean;
  focusedZoneId?: string | null;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onFocusZone: (zone: MapSceneZone) => void;
  onFocusParticipant: (participant: ParticipantData) => void;
  onSelectTurn: (uid: string) => void;
}

interface MinimapCluster {
  key: string;
  avgPct: number;
  members: { participant: ParticipantData; tileIdx: number; pct: number }[];
  hasActiveTurn: boolean;
}

const CLUSTER_PROXIMITY_PCT = 5.5;

/**
 * Compact horizontal glassmorphism progress minimap displayed cleanly in the top center.
 * - Shows the 4 scenic milestones (Porto -> Vila -> Bosque -> Farol) connected by a dashed line.
 * - Clusters 2+ overlapping/nearby participants into a clean numeric counter badge.
 * - Clicking a cluster opens a compact student list to focus the camera or pass the turn.
 */
export const JourneyMinimap: React.FC<JourneyMinimapProps> = ({
  zones,
  totalTiles,
  participants,
  activeTurnUid,
  isTeacher,
  focusedZoneId = null,
  sprites,
  onFocusZone,
  onFocusParticipant,
  onSelectTurn,
}) => {
  const [openClusterKey, setOpenClusterKey] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const safeTotal = Math.max(2, totalTiles);
  const activePlayer = participants.find((p) => p.uid === activeTurnUid) || participants[0];
  const activeTileIdx = Math.max(0, Math.min(safeTotal - 1, activePlayer?.trailTileIndex ?? 0));

  const activePlayerZoneId =
    zones.find((z) => activeTileIdx >= z.startIndex && activeTileIdx <= z.endIndex)?.id ||
    zones[0]?.id;

  const highlightedZoneId =
    focusedZoneId && !focusedZoneId.startsWith('player-') ? focusedZoneId : activePlayerZoneId;

  // Group participants sharing the same tile or within close horizontal proximity
  const clusters: MinimapCluster[] = useMemo(() => {
    const items = participants
      .map((participant) => {
        const tileIdx = Math.max(0, Math.min(safeTotal - 1, participant.trailTileIndex));
        const pct = (tileIdx / (safeTotal - 1)) * 100;
        return { participant, tileIdx, pct };
      })
      .sort((a, b) => a.pct - b.pct);

    const groups: { participant: ParticipantData; tileIdx: number; pct: number }[][] = [];
    for (const item of items) {
      const lastGroup = groups[groups.length - 1];
      if (
        lastGroup &&
        (lastGroup[0].tileIdx === item.tileIdx ||
          Math.abs(item.pct - lastGroup[lastGroup.length - 1].pct) <= CLUSTER_PROXIMITY_PCT)
      ) {
        lastGroup.push(item);
      } else {
        groups.push([item]);
      }
    }

    return groups.map((members) => {
      // Put active turn player first so they appear at the top of the popover list
      const ordered = [...members].sort((a, b) => {
        if (a.participant.uid === activeTurnUid) return -1;
        if (b.participant.uid === activeTurnUid) return 1;
        return b.tileIdx - a.tileIdx;
      });
      const avgPct = ordered.reduce((sum, m) => sum + m.pct, 0) / ordered.length;
      const key = ordered.map((m) => m.participant.uid).sort().join('|');
      return {
        key,
        avgPct,
        members: ordered,
        hasActiveTurn: ordered.some((m) => m.participant.uid === activeTurnUid),
      };
    });
  }, [participants, safeTotal, activeTurnUid]);

  // Close cluster popover on outside click or Escape
  useEffect(() => {
    if (!openClusterKey) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenClusterKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenClusterKey(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openClusterKey]);

  const formatTileLabel = (tileIdx: number) => {
    if (tileIdx === 0) return 'GO';
    if (tileIdx === safeTotal - 1) return 'FIN';
    return `Casa ${tileIdx}`;
  };

  return (
    <div
      ref={rootRef}
      aria-label="Mapa de progresso da jornada"
      className="pointer-events-auto relative hud-glass rounded-2xl px-3.5 sm:px-4 py-1.5 w-[min(390px,92vw)] shadow-[0_10px_24px_-8px_rgba(43,30,16,0.2)]"
    >
      {/* Row 1: Clickable Milestone Labels (Porto -> Vila -> Bosque -> Farol) */}
      <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs">
        {zones.map((zone, idx) => {
          const isHighlighted = zone.id === highlightedZoneId;
          return (
            <React.Fragment key={zone.id}>
              <button
                type="button"
                onClick={() => {
                  setOpenClusterKey(null);
                  onFocusZone(zone);
                }}
                title={`Ir para ${zone.name} (${zone.subtitle})`}
                className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isHighlighted
                    ? 'font-display font-extrabold text-[#9A4A07] bg-[#FEF3C7]/75'
                    : 'font-semibold text-[#5E4B39] hover:text-[#2B2118] hover:bg-white/60'
                }`}
              >
                {zone.name}
              </button>
              {idx < zones.length - 1 && (
                <span
                  aria-hidden="true"
                  className="text-[10px] text-[#A89278] select-none shrink-0"
                >
                  →
                </span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Row 2: Dashed Progress Track + Zone Nodes + Single Pins or Cluster Counters */}
      <div className="relative mt-1 mx-3.5 h-6 flex items-center">
        {/* Soft dashed journey line */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-[1.5px] border-dashed border-[#B8A186]"
        />

        {/* 4 Clickable Milestone Dots */}
        {zones.map((zone, idx) => {
          const pct = zones.length > 1 ? (idx / (zones.length - 1)) * 100 : 0;
          const isHighlighted = zone.id === highlightedZoneId;
          return (
            <button
              key={`dot-${zone.id}`}
              type="button"
              onClick={() => {
                setOpenClusterKey(null);
                onFocusZone(zone);
              }}
              aria-label={`Deslizar câmera para ${zone.name}`}
              style={{ left: `${pct}%` }}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border-[1.5px] transition-all cursor-pointer z-[5] ${
                isHighlighted
                  ? 'border-[#D97706] bg-[#FEF3C7] scale-115'
                  : 'border-[#A68E72] bg-[#FFFBF2] hover:border-[#D97706] hover:scale-110'
              }`}
            />
          );
        })}

        {/* Participant Pins & Smart Cluster Counters */}
        {clusters.map((cluster) => {
          const isMulti = cluster.members.length > 1;
          const isOpen = openClusterKey === cluster.key;

          if (!isMulti) {
            const { participant: p, tileIdx } = cluster.members[0];
            const isTurn = p.uid === activeTurnUid;
            const mascotId = resolveMascotId(p.avatarStyle);
            const meta = getMascotMeta(p.avatarStyle);
            const portraitUrl = sprites[mascotId]?.portraitUrl;
            const firstName = p.displayName.split(' ')[0];

            return (
              <button
                key={cluster.key}
                type="button"
                onClick={() => {
                  setOpenClusterKey(null);
                  onFocusParticipant(p);
                }}
                title={`Focar em ${firstName} (${formatTileLabel(tileIdx)})`}
                aria-label={`Focar câmera em ${firstName}, ${formatTileLabel(tileIdx)}`}
                style={{
                  left: `${cluster.avgPct.toFixed(2)}%`,
                  zIndex: isTurn ? 20 : 12,
                }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full overflow-hidden flex items-center justify-center bg-[#FFF9ED] transition-all duration-300 cursor-pointer hover:scale-115 focus-visible:outline-none ${
                  isTurn
                    ? 'ring-2 ring-[#F59E0B] border border-[#FFFDF7] shadow-[0_3px_8px_rgba(180,83,9,0.38)]'
                    : 'border-[1.5px] border-[#CBB89E] shadow-xs'
                }`}
              >
                {portraitUrl ? (
                  <img
                    src={portraitUrl}
                    alt={firstName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[12px] leading-none">{meta.emoji}</span>
                )}
              </button>
            );
          }

          // 2+ clustered participants: clean numeric counter badge with interactive student focus popover
          const lead = cluster.members[0].participant;
          const leadMascotId = resolveMascotId(lead.avatarStyle);
          const leadPortrait = sprites[leadMascotId]?.portraitUrl;
          // Keep popover inside viewport edges horizontally
          const popoverAlignClass =
            cluster.avgPct < 24
              ? 'left-0 translate-x-0'
              : cluster.avgPct > 76
                ? 'right-0 translate-x-0'
                : 'left-1/2 -translate-x-1/2';

          return (
            <div
              key={cluster.key}
              style={{
                left: `${cluster.avgPct.toFixed(2)}%`,
                zIndex: isOpen ? 40 : cluster.hasActiveTurn ? 24 : 16,
              }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-500 ease-out"
            >
              <button
                type="button"
                onClick={() => setOpenClusterKey((cur) => (cur === cluster.key ? null : cluster.key))}
                aria-expanded={isOpen}
                aria-label={`${cluster.members.length} participantes juntos — abrir lista para focar`}
                title={`${cluster.members.length} alunos aqui — clique para escolher foco`}
                className={`h-6 rounded-full pl-1 pr-2 inline-flex items-center gap-1 bg-[#FFFBF2] transition-all cursor-pointer hover:scale-105 focus-visible:outline-none ${
                  cluster.hasActiveTurn || isOpen
                    ? 'ring-2 ring-[#F59E0B] border border-[#FFFDF7] shadow-[0_3px_10px_rgba(180,83,9,0.36)] text-[#7C3F08]'
                    : 'border border-[#C9B496] shadow-xs text-[#4A3826]'
                }`}
              >
                <span className="w-4 h-4 rounded-full overflow-hidden bg-[#F7EBD5] flex items-center justify-center shrink-0">
                  {leadPortrait ? (
                    <img
                      src={leadPortrait}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Users className="w-2.5 h-2.5 text-[#9A4A07]" />
                  )}
                </span>
                <span className="font-display text-[11px] font-extrabold tabular-nums leading-none">
                  {cluster.members.length}
                </span>
              </button>

              {/* Cluster Student Focus Popover */}
              {isOpen && (
                <div
                  className={`frosted-popover animate-dock-pop absolute top-full mt-2.5 ${popoverAlignClass} w-[236px] rounded-2xl p-2 z-50 space-y-1`}
                >
                  <div className="px-2 py-1 flex items-center justify-between border-b border-[#E7D8C0]/80">
                    <span className="font-display text-[11px] font-bold text-[#6B5B4B]">
                      {cluster.members.length} alunos nesta região
                    </span>
                    <span className="text-[10px] font-semibold text-[#9A7F63]">Focar</span>
                  </div>

                  {cluster.members.map(({ participant: m, tileIdx }) => {
                    const isTurn = m.uid === activeTurnUid;
                    const mId = resolveMascotId(m.avatarStyle);
                    const mMeta = getMascotMeta(m.avatarStyle);
                    const mPortrait = sprites[mId]?.portraitUrl;
                    const firstName = m.displayName.split(' ')[0];

                    return (
                      <div
                        key={m.uid}
                        className={`flex items-center gap-1.5 rounded-xl p-1 transition-colors ${
                          isTurn ? 'bg-[#FEF3C7]/65' : 'hover:bg-[#F7EFE0]/85'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onFocusParticipant(m);
                            setOpenClusterKey(null);
                          }}
                          className="flex-1 flex items-center gap-2 min-w-0 text-left px-1 py-0.5 rounded-lg cursor-pointer"
                        >
                          <span
                            className="w-7 h-7 rounded-full overflow-hidden bg-[#F7EBD5] border border-[#FFFBF2] flex items-center justify-center shrink-0"
                            style={{
                              boxShadow: `0 0 0 1.5px ${isTurn ? '#F59E0B' : m.avatarColor}`,
                            }}
                          >
                            {mPortrait ? (
                              <img
                                src={mPortrait}
                                alt={firstName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs">{mMeta.emoji}</span>
                            )}
                          </span>
                          <div className="min-w-0 leading-tight">
                            <div className="text-xs font-bold text-[#2B2118] truncate flex items-center gap-1">
                              <span>{firstName}</span>
                              <Crosshair className="w-3 h-3 text-[#B45309] opacity-70 shrink-0" />
                            </div>
                            <div className="text-[10px] font-semibold text-[#7A6550] tabular-nums">
                              {formatTileLabel(tileIdx)} · {m.score} pts
                            </div>
                          </div>
                        </button>

                        {isTeacher &&
                          (isTurn ? (
                            <span className="text-[10px] font-bold text-[#9A4A07] px-2 py-1 shrink-0 whitespace-nowrap">
                              Na vez
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectTurn(m.uid);
                                setOpenClusterKey(null);
                              }}
                              className="rounded-lg bg-[#FFFDF8] border border-[#E5D4B8] hover:border-[#D97706] hover:bg-[#FFF7E6] px-2 py-1 text-[10px] font-bold text-[#6E4512] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                            >
                              Dar vez
                            </button>
                          ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
