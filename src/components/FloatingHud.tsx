import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Compass,
  Crosshair,
  Dices,
  Layers,
  Link2,
  Lock,
  Map as MapIcon,
  Maximize2,
  PackagePlus,
  Pause,
  PenTool,
  Plane,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BoardData,
  DiceMode,
  MapScenarioId,
  ParticipantData,
  PropTypeId,
  RoomData,
} from '../types';
import { DICE_MODES } from '../data/presets';
import type { TtsAccent } from '../lib/audio';
import {
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';
import { PROP_CATALOG } from '../lib/propSprites';
import {
  SCENARIO_MAPS,
  getScenarioWorld,
  resolveMapId,
  type MapSceneZone,
} from '../config/boardMaps';
import { JourneyMinimap } from './JourneyMinimap';

type DockPopover = 'none' | 'timer' | 'settings' | 'scenarios' | 'props';

interface FloatingHudProps {
  room: RoomData;
  boards: BoardData[];
  activeBoard: BoardData | null;
  participants: ParticipantData[];
  activeTurnUid: string;
  isTeacher: boolean;
  canRollDice: boolean;
  isRollingUI: boolean;
  creatorOpen: boolean;
  toolkitOpen: boolean;
  displayRemainingSec: number;
  accent: TtsAccent;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onExitRoom: () => void;
  onSelectBoard: (boardId: string) => void;
  onToggleCreator: () => void;
  onToggleToolkit: () => void;
  onOpenShare: () => void;
  onSelectTurn: (uid: string) => void;
  onRollDice: () => void;
  onChangeDiceMode: (mode: DiceMode) => void;
  onTimerControl: (action: 'start' | 'pause' | 'reset', presetSec?: number) => void;
  onToggleAccent: () => void;
  onToggleLock: () => void;
  onToggleSync: () => void;
  onResetCamera: () => void;
  cameraMode?: 'follow' | 'overview';
  focusedZoneId?: string | null;
  onToggleCameraMode?: () => void;
  onFocusZone?: (zone: MapSceneZone) => void;
  onFocusParticipant?: (participant: ParticipantData) => void;
  propSprites?: Partial<Record<PropTypeId, string>>;
  onSelectScenario?: (mapId: MapScenarioId) => void;
  onAddProp?: (propType: PropTypeId) => void;
  onSwitchRoleplayTheme?: (theme: 'coffeeshop' | 'airport') => void;
  turnIntroBanner?: string;
  onDismissTurnIntro?: () => void;
  onResetDemo?: () => void;
  showShareButton?: boolean;
}

export const FloatingHud: React.FC<FloatingHudProps> = ({
  room,
  boards,
  activeBoard,
  participants,
  activeTurnUid,
  isTeacher,
  canRollDice,
  isRollingUI,
  creatorOpen,
  toolkitOpen,
  displayRemainingSec,
  accent,
  sprites,
  onExitRoom,
  onSelectBoard,
  onToggleCreator,
  onToggleToolkit,
  onOpenShare,
  onSelectTurn,
  onRollDice,
  onChangeDiceMode,
  onTimerControl,
  onToggleAccent,
  onToggleLock,
  onToggleSync,
  onResetCamera,
  cameraMode = 'follow',
  focusedZoneId = null,
  onToggleCameraMode,
  onFocusZone,
  onFocusParticipant,
  propSprites = {},
  onSelectScenario,
  onAddProp,
  onSwitchRoleplayTheme,
  turnIntroBanner,
  onDismissTurnIntro,
  onResetDemo,
  showShareButton = true,
}) => {
  const [dockPopover, setDockPopover] = useState<DockPopover>('none');
  const [boardMenuOpen, setBoardMenuOpen] = useState(false);
  const boardMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!creatorOpen && (dockPopover === 'scenarios' || dockPopover === 'props')) {
      setDockPopover('none');
    }
  }, [creatorOpen, dockPopover]);

  useEffect(() => {
    if (!boardMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (boardMenuRef.current && !boardMenuRef.current.contains(e.target as Node)) {
        setBoardMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBoardMenuOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [boardMenuOpen]);

  const mins = String(Math.floor(displayRemainingSec / 60)).padStart(2, '0');
  const secs = String(displayRemainingSec % 60).padStart(2, '0');
  const isTrail = activeBoard?.type === 'trail';
  const isRoleplay = activeBoard?.type === 'roleplay';
  const isStorybookScene = isTrail || isRoleplay;
  const isTrailEdit = Boolean(isTrail && isTeacher && creatorOpen);
  const activeScenarioId = resolveMapId(activeBoard?.selectedMapId);
  const activeWorld = getScenarioWorld(activeScenarioId);
  const placedPropsCount = activeBoard?.placedProps?.length || 0;

  const getShortTabLabel = (b: BoardData) => {
    if (b.type === 'trail') return 'Trilha';
    if (b.type === 'roleplay') return b.theme === 'airport' ? 'Aeroporto' : 'Café';
    if (b.type === 'cards') return 'Memória';
    return 'Quadro';
  };

  const renderBoardIcon = (b: BoardData, className = 'w-3.5 h-3.5 shrink-0') => {
    if (b.type === 'trail') return <Dices className={className} />;
    if (b.type === 'roleplay') return <Compass className={className} />;
    if (b.type === 'cards') return <Layers className={className} />;
    return <StickyNote className={className} />;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* TOP FLOATING ROW: Top-Left Lesson + Board Dropdown · Top-Center Journey Minimap · Top-Right Actions */}
      <div className="relative flex items-center justify-between gap-2">
        {/* 1. Top-Left Lesson Title + Connected Board Switcher Dropdown */}
        <div ref={boardMenuRef} className="pointer-events-auto relative min-w-0 max-w-[58vw] sm:max-w-[340px]">
          <div className="hud-glass rounded-full pl-1.5 pr-1.5 py-1 flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onExitRoom}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#5C4936] hover:bg-[#2B2118]/8 transition-colors cursor-pointer shrink-0"
              title={showShareButton ? 'Voltar para salas' : 'Voltar para a tela inicial'}
              aria-label={showShareButton ? 'Voltar para salas' : 'Voltar para a tela inicial'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setBoardMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={boardMenuOpen}
              title="Trocar board desta aula"
              className={`min-w-0 flex-1 rounded-full pl-1.5 pr-2.5 py-1 flex items-center gap-1.5 text-left transition-colors cursor-pointer ${
                boardMenuOpen ? 'bg-[#FFF5DF]' : 'hover:bg-white/60'
              }`}
            >
              <span className="font-display text-xs sm:text-[13px] font-bold text-[#2B2118] truncate">
                {room.title}
              </span>

              {activeBoard && (
                <>
                  <span className="text-[#C9B79C] shrink-0" aria-hidden="true">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#9A4A07] whitespace-nowrap shrink-0">
                    {renderBoardIcon(activeBoard, 'w-3.5 h-3.5 shrink-0 text-[#C26A0E]')}
                    <span>{getShortTabLabel(activeBoard)}</span>
                  </span>
                </>
              )}

              <ChevronDown
                className={`w-3.5 h-3.5 text-[#7A6855] shrink-0 transition-transform duration-200 ${
                  boardMenuOpen ? 'rotate-180 text-[#9A4A07]' : ''
                }`}
              />
            </button>
          </div>

          {/* Dropdown Menu Listing All Boards Connected to This Lesson */}
          {boardMenuOpen && (
            <div
              role="menu"
              aria-label="Boards conectados à aula"
              className="frosted-popover animate-dock-pop absolute left-0 top-full mt-2 w-[272px] max-w-[calc(100vw-24px)] rounded-2xl p-2 z-50"
            >
              <div className="flex items-center justify-between gap-2 px-2.5 pt-1 pb-2 border-b border-[#E5D6BE]/80">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8C765C]">
                    Boards da aula
                  </div>
                  <div className="font-display text-xs font-bold text-[#2B2118] truncate">
                    {room.title}
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#B45309] bg-[#FFF4DA] border border-[#F59E0B]/30 rounded-full px-2 py-0.5 shrink-0">
                  {room.level}
                </span>
              </div>

              <div className="mt-1.5 space-y-1 max-h-[260px] overflow-y-auto thin-scroll">
                {boards.map((b) => {
                  const isActive = b.boardId === activeBoard?.boardId;
                  return (
                    <button
                      key={b.boardId}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectBoard(b.boardId);
                        setBoardMenuOpen(false);
                      }}
                      className={`w-full rounded-xl px-2.5 py-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#FFF5DF] text-[#9A4A07] ring-1 ring-[#F59E0B]/35'
                          : 'text-[#3D2E20] hover:bg-white/80'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isActive
                            ? 'bg-[#F59E0B]/18 text-[#B45309]'
                            : 'bg-[#F3E9D8] text-[#6B5340]'
                        }`}
                      >
                        {renderBoardIcon(b, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="text-xs font-bold truncate">
                          {getShortTabLabel(b)}
                          {b.title && b.title !== getShortTabLabel(b) && (
                            <span className="font-medium text-[#7A6855]"> · {b.title}</span>
                          )}
                        </div>
                        {b.subtitle && (
                          <div className="text-[11px] text-[#7A6855] truncate mt-0.5">
                            {b.subtitle}
                          </div>
                        )}
                      </div>
                      {isActive && (
                        <Check className="w-4 h-4 text-[#D97706] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 2. Top-Center Journey Progress Minimap (Desktop, single clean top row on Trail) */}
        {isTrail && activeBoard && onFocusZone && (
          <div className="hidden md:flex md:absolute md:left-1/2 md:-translate-x-1/2 md:top-0">
            <JourneyMinimap
              zones={activeWorld.zones}
              totalTiles={activeBoard.tiles.length}
              participants={participants}
              activeTurnUid={activeTurnUid}
              focusedZoneId={focusedZoneId}
              isTeacher={isTeacher}
              sprites={sprites}
              onFocusZone={onFocusZone}
              onFocusParticipant={(p) => onFocusParticipant?.(p)}
              onSelectTurn={onSelectTurn}
            />
          </div>
        )}

        {/* 3. Top-Right Quick Actions */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {isTeacher && (
            <div className="hud-glass rounded-full p-1 flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => creatorOpen && onToggleCreator()}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  !creatorOpen
                    ? 'bg-[#2B2118] text-[#FFFBF2] shadow-xs'
                    : 'text-[#6B5B4B] hover:text-[#2B2118]'
                }`}
              >
                Aula
              </button>
              <button
                type="button"
                onClick={() => !creatorOpen && onToggleCreator()}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  creatorOpen
                    ? 'bg-[#D97706] text-white shadow-xs'
                    : 'text-[#6B5B4B] hover:text-[#2B2118]'
                }`}
              >
                <PenTool className="w-3 h-3" />
                <span>Editar</span>
              </button>
            </div>
          )}

          {showShareButton && (
            <button
              type="button"
              onClick={onOpenShare}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2B2118] hover:bg-[#3F3124] px-3.5 py-2 text-xs font-semibold text-[#FFFBF2] shadow-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Convidar</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Journey Progress Minimap (<md, centered cleanly under top bar) */}
      {isTrail && activeBoard && onFocusZone && (
        <div className="md:hidden flex justify-center mt-1.5">
          <JourneyMinimap
            zones={activeWorld.zones}
            totalTiles={activeBoard.tiles.length}
            participants={participants}
            activeTurnUid={activeTurnUid}
            focusedZoneId={focusedZoneId}
            isTeacher={isTeacher}
            sprites={sprites}
            onFocusZone={onFocusZone}
            onFocusParticipant={(p) => onFocusParticipant?.(p)}
            onSelectTurn={onSelectTurn}
          />
        </div>
      )}

      {/* BOTTOM FLOATING ROW: Bottom-Left Collectible Mascot Cards · Bottom-Center Tactile Dock */}
      <div className="mt-auto flex flex-col sm:flex-row items-center sm:items-end justify-between gap-2.5 relative">
        {/* 4. Bottom-Left Compact Player Cards with Collectible Mascot Portraits */}
        <div className="pointer-events-auto flex items-center gap-2 flex-wrap max-w-full sm:max-w-[36vw]">
          {participants.map((p) => {
            const isTurn = p.uid === activeTurnUid;
            const mascotId = resolveMascotId(p.avatarStyle);
            const meta = getMascotMeta(p.avatarStyle);
            const portraitUrl = sprites[mascotId]?.portraitUrl;

            return (
              <button
                key={p.uid}
                type="button"
                disabled={!isTeacher}
                onClick={() => isTeacher && onSelectTurn(p.uid)}
                title={
                  isTeacher
                    ? `Passar vez para ${p.displayName} (${meta.name})`
                    : `${p.displayName} (${meta.name})`
                }
                className={`hud-glass rounded-2xl pl-1.5 pr-3 py-1.5 flex items-center gap-2 transition-transform ${
                  isTurn ? 'active-turn-pill bg-[#FFFBF2]/95 scale-[1.03]' : 'hover:bg-[#FFFBF2]/92'
                } ${isTeacher ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className="w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center text-sm shadow-xs shrink-0 border border-[#FFF8EA] bg-[#F7EBD5]"
                  style={{ boxShadow: `0 0 0 1.5px ${isTurn ? '#F59E0B' : p.avatarColor}` }}
                >
                  {portraitUrl ? (
                    <img
                      src={portraitUrl}
                      alt={meta.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{meta.emoji}</span>
                  )}
                </span>
                <div className="text-left leading-tight min-w-0">
                  <div className="text-xs font-bold text-[#2B2118] whitespace-nowrap max-w-[78px] truncate">
                    {p.displayName.split(' ')[0]}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#8A5A1A] tabular-nums">
                    <span>{p.score} pts</span>
                    <span className="text-[#C9B79C]" aria-hidden="true">
                      ·
                    </span>
                    <span>{p.stickerCount}★</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* 5. Bottom-Center Tactile Dock (Honey-Amber Main CTA + Progressive Disclosure Icons) */}
        <div className="pointer-events-auto sm:absolute sm:left-1/2 sm:-translate-x-1/2 bottom-0 flex flex-col items-center gap-2">
          {/* Brief Turn Intro Callout Right Above Dock After Onboarding */}
          {turnIntroBanner && dockPopover === 'none' && !isRollingUI && (
            <div className="frosted-popover animate-dock-pop rounded-full pl-3.5 pr-2 py-1.5 flex items-center gap-2 text-xs font-semibold text-[#2B2118] max-w-[90vw] shadow-lg">
              <span className="truncate">{turnIntroBanner}</span>
              {onDismissTurnIntro && (
                <button
                  type="button"
                  onClick={onDismissTurnIntro}
                  aria-label="Fechar aviso"
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[#7A6855] hover:bg-[#2B2118]/8 hover:text-[#2B2118] cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Compact Contextual Popover Above Dock (Timer or Dice/Room Settings) */}
          {dockPopover === 'timer' && (
            <div className="frosted-popover animate-dock-pop rounded-2xl p-3.5 w-[240px] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B5B4B]">Cronômetro</span>
                <span className="font-mono text-lg font-bold text-[#2B2118] tabular-nums">
                  {mins}:{secs}
                </span>
              </div>
              {isTeacher ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTimerControl(room.timerRunning ? 'pause' : 'start')}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      {room.timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {room.timerRunning ? 'Pausar' : 'Iniciar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTimerControl('reset')}
                      className="rounded-xl border border-[#E5D6BE] bg-[#FFFDF8] px-2.5 py-1.5 text-[#5C4B3B] hover:bg-[#F7EFE0] cursor-pointer"
                      aria-label="Zerar"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[30, 60, 120, 300].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onTimerControl('reset', sec)}
                        className="rounded-lg bg-[#F5ECDC] hover:bg-[#FDE68A]/70 hover:text-[#92400E] py-1 text-[11px] font-mono font-semibold text-[#5C4B3B] cursor-pointer"
                      >
                        {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-[#6B5B4B]">Controlado pelo professor em tempo real.</p>
              )}
            </div>
          )}

          {dockPopover === 'settings' && (
            <div className="frosted-popover animate-dock-pop rounded-2xl p-3.5 w-[268px] space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#5C4B3B]">Modo do Dado Âmbar</span>
                  <span className="font-mono text-[11px] font-bold text-[#B45309]">
                    {room.diceLabel}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F3E9D8] p-1">
                  {DICE_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isTeacher}
                      onClick={() => onChangeDiceMode(m.id)}
                      className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                        room.diceMode === m.id
                          ? 'bg-[#FFFDF8] text-[#9A4A07] shadow-xs'
                          : 'text-[#6B5B4B] hover:text-[#2B2118]'
                      }`}
                    >
                      {m.id === 'numbers' ? '1–6' : m.label}
                    </button>
                  ))}
                </div>
              </div>

              {isTeacher && (
                <div className="flex items-center gap-1.5 pt-2 border-t border-[#E5D6BE]/80">
                  <button
                    type="button"
                    onClick={onToggleLock}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-semibold cursor-pointer ${
                      room.studentsLocked
                        ? 'border-rose-300 bg-rose-50 text-rose-700'
                        : 'border-[#E5D6BE] bg-[#FFFDF8] text-[#5C4B3B] hover:bg-[#F7EFE0]'
                    }`}
                  >
                    {room.studentsLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    {room.studentsLocked ? 'Travado' : 'Livre'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSync}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-semibold cursor-pointer ${
                      room.syncFollowTeacher
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-[#E5D6BE] bg-[#FFFDF8] text-[#6B5B4B] hover:bg-[#F7EFE0]'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    {room.syncFollowTeacher ? 'Sincron.' : 'Solto'}
                  </button>
                </div>
              )}

              {isStorybookScene && (
                <button
                  type="button"
                  onClick={() => {
                    if (isTrail && onToggleCameraMode) {
                      onToggleCameraMode();
                    } else {
                      onResetCamera();
                    }
                    setDockPopover('none');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5D6BE] bg-[#FFFDF8] py-1.5 text-xs font-semibold text-[#5C4B3B] hover:bg-[#F7EFE0] cursor-pointer"
                >
                  {isTrail && cameraMode === 'follow' ? (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-[#D97706]" />
                      Ver mapa inteiro (R)
                    </>
                  ) : isTrail ? (
                    <>
                      <Crosshair className="w-3.5 h-3.5 text-[#0F766E]" />
                      Focar no turno (1.35x)
                    </>
                  ) : (
                    <>
                      <Crosshair className="w-3.5 h-3.5" />
                      Centralizar mapa (R)
                    </>
                  )}
                </button>
              )}

              {onResetDemo && (
                <button
                  type="button"
                  onClick={() => {
                    setDockPopover('none');
                    onResetDemo();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFF7E6] py-1.5 text-xs font-semibold text-[#9A4A07] hover:bg-[#FDE68A]/55 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reiniciar Demo (GO · 0 pts)
                </button>
              )}
            </div>
          )}

          {/* Edit-Mode Popover: Seletor de Cenários Padrões (2 Dioramas Curados) */}
          {dockPopover === 'scenarios' && isTrailEdit && onSelectScenario && (
            <div className="frosted-popover animate-dock-pop rounded-2xl p-3 w-[min(390px,calc(100vw-24px))] space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <div className="font-display text-xs font-extrabold text-[#2B2118]">
                    Escolher Cenário do Tabuleiro
                  </div>
                  <div className="text-[11px] text-[#7A6855]">
                    Troca instantânea preservando todos os desafios das casas
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDockPopover('none')}
                  aria-label="Fechar seletor de cenários"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#7A6855] hover:bg-[#2B2118]/8 hover:text-[#2B2118] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SCENARIO_MAPS.map((scenario) => {
                  const selected = scenario.id === activeScenarioId;
                  const routeLabel = scenario.zones.map((z) => z.name).join(' → ');
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      onClick={() => {
                        onSelectScenario(scenario.id);
                        setDockPopover('none');
                      }}
                      className={`group rounded-2xl overflow-hidden text-left border-2 transition-all cursor-pointer bg-[#FFFDF8] ${
                        selected
                          ? 'border-[#D97706] ring-2 ring-[#F59E0B]/30 shadow-md'
                          : 'border-[#E5D4B8] hover:border-[#F59E0B]/70'
                      }`}
                    >
                      <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#E9DEC8]">
                        <img
                          src={scenario.imageSrc}
                          alt={scenario.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#D97706] text-white flex items-center justify-center shadow-sm">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <div className="p-2 leading-tight">
                        <div className="font-display text-[11px] font-extrabold text-[#2B2118] truncate">
                          {scenario.title}
                        </div>
                        <div className="text-[10px] font-medium text-[#8C7256] truncate mt-0.5">
                          {routeLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Edit-Mode Popover: Gaveta Flutuante de Elementos (9 Props 3D Diorama) */}
          {dockPopover === 'props' && isTrailEdit && onAddProp && (
            <div className="frosted-popover animate-dock-pop rounded-2xl p-3 w-[min(430px,calc(100vw-24px))] space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div>
                  <div className="font-display text-xs font-extrabold text-[#2B2118]">
                    Elementos do Cenário (Props 3D)
                  </div>
                  <div className="text-[11px] text-[#7A6855]">
                    Clique em um item para adicionar ao centro e arraste no mapa
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDockPopover('none')}
                  aria-label="Fechar biblioteca de elementos"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#7A6855] hover:bg-[#2B2118]/8 hover:text-[#2B2118] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {PROP_CATALOG.map((item) => {
                  const spriteUrl = propSprites[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onAddProp(item.id)}
                      title={`Adicionar ${item.name} ao cenário`}
                      className="group rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] hover:border-[#F59E0B] hover:bg-[#FFF7E6] p-2 flex flex-col items-center gap-1 transition-all cursor-pointer"
                    >
                      <div className="w-12 h-12 flex items-center justify-center">
                        {spriteUrl ? (
                          <img
                            src={spriteUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="max-w-full max-h-full object-contain drop-shadow-[0_3px_4px_rgba(32,21,10,0.22)] group-hover:scale-110 transition-transform duration-150"
                          />
                        ) : (
                          <span className="text-2xl">{item.emoji}</span>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-[#3D2E20] truncate max-w-full">
                        {item.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Floating Warm Ivory Dock Bar */}
          <div className="hud-glass rounded-full px-2 py-1.5 flex items-center gap-1.5">
            {/* Primary Tactile CTA: Edit-Mode Scenario & Props OR Play-Mode Rolar Dado */}
            {isTrail && isTrailEdit && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setDockPopover((p) => (p === 'scenarios' ? 'none' : 'scenarios'))
                  }
                  title="Trocar o cenário ilustrado do tabuleiro"
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    dockPopover === 'scenarios'
                      ? 'bg-[#D97706] text-white shadow-sm'
                      : 'bg-[#FFF5DF] text-[#9A4A07] hover:bg-[#FDE68A]/70 ring-1 ring-[#F59E0B]/35'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Cenário</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDockPopover((p) => (p === 'props' ? 'none' : 'props'))
                  }
                  title="Adicionar elementos 3D decorativos ou vocabulário no cenário"
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-display font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    dockPopover === 'props'
                      ? 'bg-[#2B2118] text-[#FFFBF2] shadow-sm'
                      : 'bg-[#2B2118]/90 text-[#FFFBF2] hover:bg-[#3F3124]'
                  }`}
                >
                  <PackagePlus className="w-3.5 h-3.5 shrink-0 text-[#FBBF24]" />
                  <span>Elementos</span>
                  {placedPropsCount > 0 && (
                    <span className="font-mono text-[10px] font-bold text-[#FDE68A] tabular-nums">
                      ({placedPropsCount})
                    </span>
                  )}
                </button>
              </div>
            )}

            {isTrail && !isTrailEdit && (
              <button
                type="button"
                disabled={!canRollDice || isRollingUI}
                onClick={onRollDice}
                title="Rolar dado 3D âmbar (Espaço)"
                className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-display font-bold text-[#FFFDF7] cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Dices className={`w-4 h-4 ${isRollingUI ? 'animate-spin' : ''}`} />
                <span>{isRollingUI ? 'Rolando...' : 'Rolar Dado'}</span>
              </button>
            )}

            {isRoleplay && isTeacher && onSwitchRoleplayTheme && (
              <div className="flex items-center gap-1 bg-[#2B2118]/6 rounded-full p-0.5">
                <button
                  type="button"
                  onClick={() => onSwitchRoleplayTheme('coffeeshop')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeBoard?.theme !== 'airport'
                      ? 'bg-[#D97706] text-white shadow-xs'
                      : 'text-[#5C4B3B] hover:bg-white/70'
                  }`}
                >
                  <Coffee className="w-3.5 h-3.5" />
                  Café
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchRoleplayTheme('airport')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeBoard?.theme === 'airport'
                      ? 'bg-[#D97706] text-white shadow-xs'
                      : 'text-[#5C4B3B] hover:bg-white/70'
                  }`}
                >
                  <Plane className="w-3.5 h-3.5" />
                  Aeroporto
                </button>
              </div>
            )}

            {/* Divider when primary CTA is shown */}
            {(isTrail || (isRoleplay && isTeacher)) && (
              <div className="w-px h-6 bg-[#D8C7AF] mx-0.5" aria-hidden="true" />
            )}

            {/* Progressive Disclosure Icons */}
            <button
              type="button"
              onClick={() => {
                setDockPopover('none');
                onToggleToolkit();
              }}
              title="Baú da Aventura (Jogadores, Stickers e Extras)"
              aria-label="Baú da Aventura"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                toolkitOpen
                  ? 'bg-[#D97706] text-white shadow-xs'
                  : 'text-[#5C4B3B] hover:bg-white/75 hover:text-[#9A4A07]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setDockPopover((p) => (p === 'timer' ? 'none' : 'timer'))}
              title="Cronômetro da aula"
              aria-label="Cronômetro"
              className={`h-9 rounded-full flex items-center justify-center gap-1 px-2.5 transition-colors cursor-pointer ${
                dockPopover === 'timer' || room.timerRunning
                  ? 'bg-amber-100/95 text-[#92400E]'
                  : 'text-[#5C4B3B] hover:bg-white/75 hover:text-[#9A4A07]'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
              {room.timerRunning && (
                <span className="font-mono text-[11px] font-bold tabular-nums">
                  {mins}:{secs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleAccent}
              title={`Áudio / Pronúncia (${accent === 'en-US' ? 'Inglês Americano' : 'Inglês Britânico'})`}
              aria-label="Alternar sotaque de áudio"
              className="h-9 rounded-full flex items-center justify-center gap-1 px-2.5 text-[#5C4B3B] hover:bg-white/75 hover:text-[#9A4A07] transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span className="font-mono text-[10px] font-bold">
                {accent === 'en-US' ? 'US' : 'UK'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDockPopover((p) => (p === 'settings' ? 'none' : 'settings'))}
              title="Configurações do Dado e Ilha"
              aria-label="Configurações do Dado"
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                dockPopover === 'settings'
                  ? 'bg-[#2B2118] text-[#FFFBF2] shadow-xs'
                  : 'text-[#5C4B3B] hover:bg-white/75 hover:text-[#9A4A07]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 6. Bottom-Right Discreet Camera View Toggle ('Ver mapa inteiro' <-> 'Focar no turno') */}
        {isTrail && onToggleCameraMode ? (
          <div className="pointer-events-auto hidden sm:flex items-center">
            <button
              type="button"
              onClick={onToggleCameraMode}
              title={
                cameraMode === 'follow' && !focusedZoneId
                  ? 'Afastar câmera para ver o mapa inteiro (R)'
                  : 'Voltar o foco horizontal para o jogador da vez'
              }
              className="hud-glass rounded-full px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#3D2E20] hover:bg-[#FFFBF2]/95 transition-colors cursor-pointer whitespace-nowrap"
            >
              {cameraMode === 'follow' && !focusedZoneId ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Ver mapa inteiro</span>
                </>
              ) : (
                <>
                  <Crosshair className="w-3.5 h-3.5 text-[#0F766E]" />
                  <span>Focar no turno</span>
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="hidden sm:block w-1" aria-hidden="true" />
        )}
      </div>
    </div>
  );
};
