import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Dices,
  Play,
  Shuffle,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { AvatarStyle, ParticipantData } from '../types';
import {
  COLLECTIBLE_MASCOTS,
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';
import {
  playClickSound,
  playDiceRollSound,
  playHopSound,
  playStickerSound,
  playSuccessSound,
} from '../lib/audio';

interface StartMatchOnboardingProps {
  open: boolean;
  roomTitle: string;
  participants: ParticipantData[];
  currentUserId: string;
  initialTurnUid: string;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onSelectParticipantMascot: (uid: string, color: string, style: AvatarStyle) => void;
  onStartMatch: (starterUid: string) => void;
  onSkip: () => void;
}

type OnboardingStep = 0 | 1 | 2;
type DemoPhase = 'idle' | 'rolling' | 'hopping' | 'challenge';

const STEP_META: { title: string; label: string }[] = [
  { label: 'Personagens', title: 'Escolha os mascotes' },
  { label: 'Como jogar', title: 'Veja como funciona' },
  { label: 'Largada', title: 'Quem começa a aventura?' },
];

const DEMO_TILES = [
  { id: 'go', label: 'GO', xPct: 16, yPct: 72 },
  { id: 't1', label: '1', xPct: 39, yPct: 64 },
  { id: 't2', label: '2', xPct: 62, yPct: 69 },
  { id: 't3', label: '3', xPct: 84, yPct: 60 },
];

const DICE_PIP_COORDS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

// Rotations that orient the target face toward the viewer (+Z)
const DICE_FACE_ROTATION: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  2: { rx: 0, ry: -90 },
  3: { rx: -90, ry: 0 },
  4: { rx: 90, ry: 0 },
  5: { rx: 0, ry: 90 },
  6: { rx: 0, ry: 180 },
};

const DICE_FACES: { value: number; transform: string }[] = [
  { value: 1, transform: 'translateZ(23px)' },
  { value: 2, transform: 'rotateY(90deg) translateZ(23px)' },
  { value: 3, transform: 'rotateX(90deg) translateZ(23px)' },
  { value: 4, transform: 'rotateX(-90deg) translateZ(23px)' },
  { value: 5, transform: 'rotateY(-90deg) translateZ(23px)' },
  { value: 6, transform: 'rotateY(180deg) translateZ(23px)' },
];

export const StartMatchOnboarding: React.FC<StartMatchOnboardingProps> = ({
  open,
  roomTitle,
  participants,
  currentUserId,
  initialTurnUid,
  sprites,
  onSelectParticipantMascot,
  onStartMatch,
  onSkip,
}) => {
  const [step, setStep] = useState<OnboardingStep>(0);
  const [editingUid, setEditingUid] = useState<string>('');
  const [starterUid, setStarterUid] = useState(
    initialTurnUid || participants[0]?.uid || ''
  );
  const [shuffling, setShuffling] = useState(false);
  const [justSelectedMascot, setJustSelectedMascot] = useState<string>('');

  // Step 2 live mini-diorama motion state
  const [demoPhase, setDemoPhase] = useState<DemoPhase>('idle');
  const [demoTileIdx, setDemoTileIdx] = useState(0);
  const [demoDiceValue, setDemoDiceValue] = useState(2);
  const [diceSpinDeg, setDiceSpinDeg] = useState({ rx: -18, ry: 26 });
  const [diceTossKey, setDiceTossKey] = useState(0);
  const [hopKey, setHopKey] = useState(0);

  const shuffleTimerRef = useRef<number | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const cycleRollIndexRef = useRef(0);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  // Reset wizard cleanly whenever modal opens
  useEffect(() => {
    if (open) {
      setStep(0);
      const preferredEdit =
        participants.find((p) => p.uid === currentUserId)?.uid ||
        participants[0]?.uid ||
        '';
      setEditingUid(preferredEdit);
      setStarterUid(initialTurnUid || participants[0]?.uid || '');
      setShuffling(false);
      setJustSelectedMascot('');
      setDemoPhase('idle');
      setDemoTileIdx(0);
    } else {
      clearDemoTimers();
    }
  }, [open, currentUserId, initialTurnUid, participants, clearDemoTimers]);

  useEffect(() => {
    return () => {
      if (shuffleTimerRef.current !== null) {
        window.clearTimeout(shuffleTimerRef.current);
      }
      clearDemoTimers();
    };
  }, [clearDemoTimers]);

  // Choreographed mini-diorama sequence for Step 2 (dice spin -> step-by-step mascot hop -> mini challenge)
  const runDemoCycle = useCallback(
    (withAudio: boolean) => {
      clearDemoTimers();
      const rollSequence = [2, 3];
      const nextRoll =
        rollSequence[cycleRollIndexRef.current % rollSequence.length];
      cycleRollIndexRef.current += 1;

      setDemoTileIdx(0);
      setDemoPhase('rolling');
      setDemoDiceValue(nextRoll);
      setDiceTossKey((k) => k + 1);

      const target = DICE_FACE_ROTATION[nextRoll] || DICE_FACE_ROTATION[2];
      // Add full 360-degree spins so the CSS 3D cube visibly tumbles on every roll
      setDiceSpinDeg((prev) => ({
        rx: Math.round(prev.rx / 360) * 360 + 360 + target.rx - 14,
        ry: Math.round(prev.ry / 360) * 360 + 360 + target.ry + 18,
      }));

      if (withAudio) {
        playDiceRollSound();
      }

      const rollDurationMs = 780;
      const hopIntervalMs = 420;

      for (let hop = 1; hop <= nextRoll; hop++) {
        const tHop = window.setTimeout(() => {
          setDemoPhase('hopping');
          setDemoTileIdx(hop);
          setHopKey((k) => k + 1);
          if (withAudio) {
            playHopSound();
          }
        }, rollDurationMs + (hop - 1) * hopIntervalMs);
        demoTimersRef.current.push(tHop);
      }

      const challengeStartMs = rollDurationMs + nextRoll * hopIntervalMs + 160;
      const tChallenge = window.setTimeout(() => {
        setDemoPhase('challenge');
        if (withAudio) {
          playSuccessSound();
        }
      }, challengeStartMs);
      demoTimersRef.current.push(tChallenge);

      // Pause gently on the landed challenge, then reset & loop silently
      const tReset = window.setTimeout(() => {
        setDemoPhase('idle');
        setDemoTileIdx(0);
      }, challengeStartMs + 2100);
      demoTimersRef.current.push(tReset);

      const tNextCycle = window.setTimeout(() => {
        runDemoCycle(false);
      }, challengeStartMs + 2650);
      demoTimersRef.current.push(tNextCycle);
    },
    [clearDemoTimers]
  );

  // Start / stop the live motion automatically when entering or leaving Step 2
  useEffect(() => {
    if (!open || step !== 1) {
      clearDemoTimers();
      return;
    }
    const startDelay = window.setTimeout(() => {
      runDemoCycle(false);
    }, 340);
    demoTimersRef.current.push(startDelay);
    return () => clearDemoTimers();
  }, [open, step, runDemoCycle, clearDemoTimers]);

  const activeEditParticipant = useMemo(() => {
    return (
      participants.find((p) => p.uid === editingUid) || participants[0] || null
    );
  }, [participants, editingUid]);

  // Mascot featured in the Step 2 mini diorama (prefers the student's chosen mascot or the active edited player's)
  const demoMascotParticipant = useMemo(() => {
    return (
      participants.find((p) => p.uid === starterUid) ||
      activeEditParticipant ||
      participants[0] ||
      null
    );
  }, [participants, starterUid, activeEditParticipant]);

  if (!open || participants.length === 0) return null;

  const selectedStarter =
    participants.find((p) => p.uid === starterUid) || participants[0];
  const demoMascotId = resolveMascotId(demoMascotParticipant?.avatarStyle);
  const demoMascotMeta = getMascotMeta(demoMascotParticipant?.avatarStyle);
  const demoMascotSprite =
    sprites[demoMascotId]?.spriteUrl || sprites[demoMascotId]?.portraitUrl;
  const activeDemoTile = DEMO_TILES[demoTileIdx] || DEMO_TILES[0];

  const handlePickMascot = (accentHex: string, mascotId: CollectibleMascotId) => {
    if (!activeEditParticipant) return;
    onSelectParticipantMascot(activeEditParticipant.uid, accentHex, mascotId);
    playStickerSound();
    setJustSelectedMascot(`${activeEditParticipant.uid}-${mascotId}-${Date.now()}`);
  };

  const handleGoToStep = (next: OnboardingStep) => {
    playClickSound();
    setStep(next);
  };

  const handleShuffleStarter = () => {
    if (shuffling || participants.length < 2) return;
    setShuffling(true);
    playDiceRollSound();

    const winnerIdx = Math.floor(Math.random() * participants.length);
    const totalTicks = 8;
    let tick = 0;

    const runTick = () => {
      tick += 1;
      if (tick < totalTicks) {
        const nextIdx = tick % participants.length;
        setStarterUid(participants[nextIdx].uid);
        shuffleTimerRef.current = window.setTimeout(runTick, 65 + tick * 15);
      } else {
        setStarterUid(participants[winnerIdx].uid);
        setShuffling(false);
        playStickerSound();
      }
    };

    runTick();
  };

  const activeLegendIdx =
    demoPhase === 'rolling'
      ? 0
      : demoPhase === 'hopping'
        ? 1
        : demoPhase === 'challenge'
          ? 2
          : -1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preparar partida"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1C140D]/32 backdrop-blur-[3px]"
    >
      <div className="frosted-popover animate-dock-pop w-full max-w-[512px] rounded-[28px] p-5 sm:p-7 text-[#2B2118] relative overflow-hidden">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between gap-4 pr-9">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Etapas">
              {STEP_META.map((item, idx) => {
                const isCurrent = step === idx;
                const isDone = step > idx;
                return (
                  <button
                    key={item.label}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Etapa ${idx + 1}: ${item.label}`}
                    onClick={() => handleGoToStep(idx as OnboardingStep)}
                    className={`h-2 rounded-full transition-all duration-200 cursor-pointer ${
                      isCurrent
                        ? 'w-7 bg-[#D97706]'
                        : isDone
                          ? 'w-3 bg-[#F59E0B]/75 hover:bg-[#D97706]'
                          : 'w-2.5 bg-[#DECBB0] hover:bg-[#CBB390]'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-xs font-semibold text-[#9A4A07] whitespace-nowrap">
              Etapa {step + 1} de 3 · {STEP_META[step].label}
            </span>
          </div>
        </div>

        {/* Quiet Skip Action */}
        <button
          type="button"
          onClick={onSkip}
          aria-label="Pular introdução"
          className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center text-[#7A6855] hover:bg-[#2B2118]/8 hover:text-[#2B2118] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* ============================================================
            ETAPA 1 — ESCOLHER OS MASCOTES (PROFESSOR & ALUNO)
            ============================================================ */}
        {step === 0 && activeEditParticipant && (
          <div key="step-0" className="animate-onb-step mt-4">
            <h2 className="font-display text-2xl font-extrabold text-[#2B2118] leading-tight text-balance">
              Quem vai explorar a ilha?
            </h2>
            <p className="text-[13px] text-[#6B5B4B] mt-1">
              Escolha o mascote de cada jogador antes de começar.
            </p>

            {/* Player Switcher Segmented Control */}
            {participants.length > 1 && (
              <div className="mt-4 p-1 rounded-2xl bg-[#EFE4D1]/80 grid grid-cols-2 gap-1">
                {participants.map((p) => {
                  const isEditing = p.uid === activeEditParticipant.uid;
                  const pMascotId = resolveMascotId(p.avatarStyle);
                  const pMeta = getMascotMeta(p.avatarStyle);
                  const portrait = sprites[pMascotId]?.portraitUrl;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setEditingUid(p.uid);
                      }}
                      className={`rounded-xl px-3 py-2 flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                        isEditing
                          ? 'bg-[#FFFDF9] text-[#2B2118] shadow-xs ring-1 ring-[#D97706]/30'
                          : 'text-[#6B5B4B] hover:text-[#2B2118]'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-lg overflow-hidden bg-[#F7EBD5] border border-white flex items-center justify-center shrink-0">
                        {portrait ? (
                          <img
                            src={portrait}
                            alt={pMeta.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base">{pMeta.emoji}</span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          {p.displayName}
                        </div>
                        <div className="text-[11px] text-[#85725F] truncate">
                          {pMeta.shortName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 4 Spacious Mascot Collectible Cards */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {COLLECTIBLE_MASCOTS.map((m) => {
                const isSelected =
                  resolveMascotId(activeEditParticipant.avatarStyle) === m.id;
                const spriteUrl = sprites[m.id]?.spriteUrl;
                const portraitUrl = sprites[m.id]?.portraitUrl;
                const isFreshPop = justSelectedMascot.startsWith(
                  `${activeEditParticipant.uid}-${m.id}-`
                );

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handlePickMascot(m.accentHex, m.id)}
                    className={`relative rounded-2xl border-2 px-2.5 py-3.5 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#D97706] bg-[#FFF8E8] shadow-sm -translate-y-0.5'
                        : 'border-[#E6D8C0] bg-[#FFFDF9]/90 hover:bg-[#FAF2E4] hover:border-[#D6BE9B]'
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#D97706] text-white flex items-center justify-center shadow-xs"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}

                    <div
                      key={isFreshPop ? justSelectedMascot : m.id}
                      className={`w-16 h-16 rounded-2xl bg-gradient-to-b from-[#FFFDF8] to-[#F4E6CE] flex items-center justify-center overflow-hidden ${
                        isFreshPop ? 'animate-onb-select-pop' : ''
                      }`}
                    >
                      {spriteUrl ? (
                        <img
                          src={spriteUrl}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 object-contain drop-shadow-[0_6px_8px_rgba(43,33,24,0.2)]"
                        />
                      ) : portraitUrl ? (
                        <img
                          src={portraitUrl}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-3xl">{m.emoji}</span>
                      )}
                    </div>

                    <div className="text-center">
                      <div className="text-xs font-extrabold text-[#2B2118] whitespace-nowrap">
                        {m.shortName}
                      </div>
                      <div className="text-[10px] font-medium text-[#85725F] leading-tight mt-0.5 truncate max-w-[92px]">
                        {m.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Step 1 Footer */}
            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="text-xs text-[#7A6855] truncate">
                {roomTitle}
              </span>
              <button
                type="button"
                onClick={() => handleGoToStep(1)}
                className="tactile-roll-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-display font-bold text-[#FFFDF7] whitespace-nowrap shrink-0"
              >
                Próximo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            ETAPA 2 — COMO JOGAR (MINI TRILHA VIVA COM DADO 3D & SALTO)
            ============================================================ */}
        {step === 1 && (
          <div key="step-1" className="animate-onb-step mt-4">
            <h2 className="font-display text-2xl font-extrabold text-[#2B2118] leading-tight text-balance">
              Veja como é fácil jogar!
            </h2>
            <p className="text-[13px] text-[#6B5B4B] mt-1">
              O dado gira, seu mascote salta pelas casas e abre um desafio em inglês.
            </p>

            {/* Live Sunny Island Mini-Diorama Stage */}
            <div
              className="mt-4 relative h-[214px] w-full rounded-[22px] overflow-hidden border-2 border-[#DECBB0] shadow-inner select-none"
              style={{
                background:
                  'linear-gradient(180deg, #CFEAFA 0%, #EAF5E4 44%, #B9D99B 64%, #8FBD70 100%)',
              }}
            >
              {/* Soft Golden Sun Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 right-10 w-28 h-28 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(253,224,71,0.22) 52%, transparent 74%)',
                }}
              />

              {/* Soft Rolling Meadow Hills */}
              <svg
                aria-hidden="true"
                viewBox="0 0 460 214"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <path
                  d="M0,130 Q115,96 235,124 T460,114 L460,214 L0,214 Z"
                  fill="#A5CC82"
                  opacity="0.72"
                />
                {/* Winding warm sand trail connecting GO -> 1 -> 2 -> 3 */}
                <path
                  d="M42,162 C115,152 145,134 185,138 C230,142 255,152 292,148 C338,143 365,130 422,126"
                  fill="none"
                  stroke="#EBD6B1"
                  strokeWidth="34"
                  strokeLinecap="round"
                />
                <path
                  d="M42,162 C115,152 145,134 185,138 C230,142 255,152 292,148 C338,143 365,130 422,126"
                  fill="none"
                  stroke="#F7EBD5"
                  strokeWidth="22"
                  strokeLinecap="round"
                  strokeDasharray="1 0"
                />
              </svg>

              {/* Interactive 3D Honey-Amber Die (Top-Left of Diorama) */}
              <button
                type="button"
                onClick={() => runDemoCycle(true)}
                aria-label="Testar rolagem do dado na demonstração"
                title="Clique para girar o dado novamente"
                className="group absolute top-4 left-4 z-20 flex items-center gap-2.5 rounded-2xl p-1.5 focus-visible:outline-2 focus-visible:outline-[#D97706] cursor-pointer"
              >
                <div
                  key={diceTossKey}
                  className={`onb-dice-scene ${
                    demoPhase === 'rolling' ? 'onb-dice-toss' : ''
                  }`}
                >
                  <div
                    className="onb-dice-cube"
                    style={{
                      transform: `rotateX(${diceSpinDeg.rx}deg) rotateY(${diceSpinDeg.ry}deg)`,
                    }}
                  >
                    {DICE_FACES.map((face) => (
                      <div
                        key={face.value}
                        className="onb-dice-face"
                        style={{ transform: face.transform }}
                      >
                        {(DICE_PIP_COORDS[face.value] || []).map(([px, py], i) => (
                          <span
                            key={i}
                            className="onb-dice-pip absolute -translate-x-1/2 -translate-y-1/2"
                            style={{ left: `${px}%`, top: `${py}%` }}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Roll Value Readout */}
                <div className="text-left">
                  <div className="font-display text-xs font-extrabold text-[#5B3507] drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
                    {demoPhase === 'rolling'
                      ? 'Girando...'
                      : `Tirou ${demoDiceValue}!`}
                  </div>
                  <div className="text-[10px] font-semibold text-[#6B533B] group-hover:text-[#9A4A07] transition-colors">
                    Toque para girar
                  </div>
                </div>
              </button>

              {/* Mini English Challenge Card Pop-in (Appears on landing) */}
              {demoPhase === 'challenge' && (
                <div className="onb-challenge-pop absolute top-3.5 right-3.5 z-20 w-[168px] rounded-2xl bg-[#FFFDF8]/96 border border-[#E5C892] shadow-lg p-2.5">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#B45309]">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Desafio
                    </span>
                    <span className="font-mono text-[#059669]">+10 pts</span>
                  </div>
                  <div className="mt-1 font-display text-xs font-extrabold text-[#2B2118] leading-snug">
                    “Say hello in English!”
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#6B5B4B]">
                    <Volume2 className="w-3 h-3 text-[#D97706]" />
                    Com áudio nativo
                  </div>
                </div>
              )}

              {/* 4 Ceramic Mini-Tiles on the Sand Path */}
              {DEMO_TILES.map((tile, idx) => {
                const isLanded = idx === demoTileIdx;
                const isVisited = idx < demoTileIdx;
                const isGoal = idx === DEMO_TILES.length - 1;
                return (
                  <div
                    key={tile.id}
                    style={{ left: `${tile.xPct}%`, top: `${tile.yPct}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 z-10"
                  >
                    <div
                      className={`w-11 h-9 rounded-xl flex items-center justify-center font-display text-xs font-extrabold transition-all duration-200 ${
                        isLanded
                          ? 'scale-110 ring-3 ring-[#F59E0B]/60'
                          : isVisited
                            ? 'opacity-95'
                            : 'opacity-90'
                      }`}
                      style={{
                        background: isGoal
                          ? 'linear-gradient(180deg, #FEF5C3 0%, #F7D86A 100%)'
                          : idx === 0
                            ? 'linear-gradient(180deg, #DCFCE7 0%, #A7F3D0 100%)'
                            : 'linear-gradient(180deg, #FFFDF8 0%, #F4E8D4 100%)',
                        color: isGoal
                          ? '#78350F'
                          : idx === 0
                            ? '#065F46'
                            : '#5C4430',
                        boxShadow: isGoal
                          ? '0 4px 0 #C49320, 0 7px 12px rgba(43,33,24,0.2)'
                          : idx === 0
                            ? '0 4px 0 #34D399, 0 7px 12px rgba(43,33,24,0.18)'
                            : '0 4px 0 #D0BC9C, 0 7px 12px rgba(43,33,24,0.18)',
                      }}
                    >
                      {tile.label}
                    </div>
                  </div>
                );
              })}

              {/* Animated Chosen Mascot Hopping Across Ceramic Tiles */}
              <div
                style={{
                  left: `${activeDemoTile.xPct}%`,
                  top: `${activeDemoTile.yPct - 18}%`,
                  transition: 'left 360ms cubic-bezier(0.25, 0.85, 0.35, 1), top 360ms ease',
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none flex flex-col items-center"
              >
                {/* Mascot Sprite with Parabolic Hop */}
                <div
                  key={`hop-${hopKey}`}
                  className={`relative ${
                    demoPhase === 'hopping'
                      ? 'onb-mascot-hop'
                      : demoPhase === 'challenge'
                        ? 'mascot-celebrate-bounce'
                        : 'mascot-idle-bob'
                  }`}
                >
                  {demoPhase === 'challenge' && (
                    <>
                      <span className="mascot-sparkle absolute -top-2 -left-2 text-sm">
                        ✨
                      </span>
                      <span
                        className="mascot-sparkle absolute -top-3 -right-2 text-sm"
                        style={{ animationDelay: '0.35s' }}
                      >
                        ⭐
                      </span>
                    </>
                  )}
                  {demoMascotSprite ? (
                    <img
                      src={demoMascotSprite}
                      alt={demoMascotMeta.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 object-contain drop-shadow-[0_8px_10px_rgba(43,33,24,0.26)]"
                    />
                  ) : (
                    <span className="text-4xl">{demoMascotMeta.emoji}</span>
                  )}
                </div>

                {/* Synchronized Elastic Ground Shadow */}
                <div
                  key={`shadow-${hopKey}`}
                  className={`-mt-2 w-10 h-2.5 rounded-full bg-[#3A2B1C] ${
                    demoPhase === 'hopping' ? 'onb-shadow-hop' : 'opacity-30'
                  }`}
                />
              </div>
            </div>

            {/* Synchronized 3-Step Micro Legend (Clean Unboxed Typography) */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs">
              {[
                { num: '1.', text: 'Role o dado' },
                { num: '2.', text: 'Mascote salta' },
                { num: '3.', text: 'Resolva o desafio' },
              ].map((cue, idx) => {
                const isActive = activeLegendIdx === idx;
                return (
                  <React.Fragment key={cue.num}>
                    {idx > 0 && (
                      <span className="text-[#CBB89D]" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span
                      className={`transition-colors duration-200 ${
                        isActive
                          ? 'font-extrabold text-[#B45309]'
                          : 'font-medium text-[#6B5B4B]'
                      }`}
                    >
                      <strong className="text-[#9A4A07]">{cue.num}</strong>{' '}
                      {cue.text}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Step 2 Footer */}
            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleGoToStep(0)}
                className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar
              </button>
              <button
                type="button"
                onClick={() => handleGoToStep(2)}
                className="tactile-roll-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-display font-bold text-[#FFFDF7] whitespace-nowrap shrink-0"
              >
                Próximo
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            ETAPA 3 — QUEM COMEÇA & COMEÇAR PARTIDA (ETAPA DE START)
            ============================================================ */}
        {step === 2 && (
          <div key="step-2" className="animate-onb-step mt-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#2B2118] leading-tight text-balance">
                  Quem começa a aventura?
                </h2>
                <p className="text-[13px] text-[#6B5B4B] mt-1">
                  Todos largam juntos na casa GO com 0 pontos.
                </p>
              </div>
              {participants.length > 1 && (
                <button
                  type="button"
                  disabled={shuffling}
                  onClick={handleShuffleStarter}
                  className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-[#8A4B08] disabled:opacity-60 whitespace-nowrap shrink-0 mt-0.5"
                >
                  <Shuffle
                    className={`w-3.5 h-3.5 ${shuffling ? 'animate-spin' : ''}`}
                  />
                  {shuffling ? 'Sorteando...' : 'Sortear'}
                </button>
              )}
            </div>

            {/* Spacious Player Launch Cards with Newly Chosen 3D Mascots */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              {participants.map((p) => {
                const isStarter = p.uid === selectedStarter?.uid;
                const mId = resolveMascotId(p.avatarStyle);
                const mMeta = getMascotMeta(p.avatarStyle);
                const spriteUrl = sprites[mId]?.spriteUrl;
                const portraitUrl = sprites[mId]?.portraitUrl;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={shuffling}
                    onClick={() => {
                      playClickSound();
                      setStarterUid(p.uid);
                    }}
                    className={`relative rounded-2xl border-2 p-4 flex flex-col items-center text-center gap-2 transition-all cursor-pointer ${
                      isStarter
                        ? 'border-[#D97706] bg-[#FFF8E8] shadow-sm -translate-y-0.5'
                        : 'border-[#E6D8C0] bg-[#FFFDF9]/90 hover:bg-[#FAF2E4]'
                    }`}
                  >
                    {isStarter && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#D97706] text-white flex items-center justify-center shadow-xs"
                      >
                        <Dices className="w-3.5 h-3.5" />
                      </span>
                    )}

                    <div
                      className={`w-20 h-20 rounded-2xl bg-gradient-to-b from-[#FFFDF8] to-[#F4E6CE] flex items-center justify-center overflow-hidden ${
                        isStarter ? 'mascot-idle-bob' : ''
                      }`}
                    >
                      {spriteUrl ? (
                        <img
                          src={spriteUrl}
                          alt={mMeta.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 object-contain drop-shadow-[0_6px_8px_rgba(43,33,24,0.22)]"
                        />
                      ) : portraitUrl ? (
                        <img
                          src={portraitUrl}
                          alt={mMeta.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-3xl">{mMeta.emoji}</span>
                      )}
                    </div>

                    <div className="min-w-0 w-full">
                      <div className="font-display text-sm font-extrabold text-[#2B2118] truncate">
                        {p.displayName}
                      </div>
                      <div
                        className={`text-xs mt-0.5 truncate ${
                          isStarter
                            ? 'font-bold text-[#B45309]'
                            : 'font-medium text-[#7A6855]'
                        }`}
                      >
                        {isStarter
                          ? 'Abre a primeira rodada'
                          : p.role === 'teacher'
                            ? 'Professor'
                            : 'Aluno'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quiet Summary Line */}
            <div className="mt-4 text-center text-xs text-[#7A6855]">
              Primeiro turno:{' '}
              <strong className="text-[#2B2118]">
                {selectedStarter?.displayName}
              </strong>{' '}
              · Casa GO · 0 pontos
            </div>

            {/* Step 3 Footer */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={shuffling}
                onClick={() => handleGoToStep(1)}
                className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar
              </button>
              <button
                type="button"
                disabled={shuffling}
                onClick={() => selectedStarter && onStartMatch(selectedStarter.uid)}
                className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-display font-bold text-[#FFFDF7] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                Começar Partida
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
