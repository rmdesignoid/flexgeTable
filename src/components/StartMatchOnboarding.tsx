import React, { useEffect, useRef, useState } from 'react';
import { Dices, Play, Shuffle, X } from 'lucide-react';
import type { AvatarStyle, ParticipantData } from '../types';
import {
  COLLECTIBLE_MASCOTS,
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';
import { playDiceRollSound, playStickerSound } from '../lib/audio';

interface StartMatchOnboardingProps {
  open: boolean;
  roomTitle: string;
  participants: ParticipantData[];
  currentUserId: string;
  initialTurnUid: string;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onSelectMyMascot: (color: string, style: AvatarStyle) => void;
  onStartMatch: (starterUid: string) => void;
  onSkip: () => void;
}

export const StartMatchOnboarding: React.FC<StartMatchOnboardingProps> = ({
  open,
  roomTitle,
  participants,
  currentUserId,
  initialTurnUid,
  sprites,
  onSelectMyMascot,
  onStartMatch,
  onSkip,
}) => {
  const [starterUid, setStarterUid] = useState(initialTurnUid || participants[0]?.uid || '');
  const [shuffling, setShuffling] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setStarterUid(initialTurnUid || participants[0]?.uid || '');
      setShuffling(false);
    }
  }, [open, initialTurnUid, participants]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!open || participants.length === 0) return null;

  const me = participants.find((p) => p.uid === currentUserId);
  const selectedStarter =
    participants.find((p) => p.uid === starterUid) || participants[0];

  const handleShuffleStarter = () => {
    if (shuffling || participants.length < 2) return;
    setShuffling(true);
    playDiceRollSound();

    const winnerIdx = Math.floor(Math.random() * participants.length);
    const totalTicks = 7;
    let tick = 0;

    const runTick = () => {
      tick += 1;
      if (tick < totalTicks) {
        const nextIdx = tick % participants.length;
        setStarterUid(participants[nextIdx].uid);
        timerRef.current = window.setTimeout(runTick, 65 + tick * 14);
      } else {
        setStarterUid(participants[winnerIdx].uid);
        setShuffling(false);
        playStickerSound();
      }
    };

    runTick();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Preparar partida"
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1C140D]/28 backdrop-blur-[2px]"
    >
      <div className="frosted-popover animate-dock-pop w-full max-w-[468px] rounded-[26px] p-5 sm:p-6 text-[#2B2118] relative">
        {/* Quiet Skip Action */}
        <button
          type="button"
          onClick={onSkip}
          aria-label="Pular introdução"
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#7A6855] hover:bg-[#2B2118]/8 hover:text-[#2B2118] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="pr-8">
          <p className="text-xs font-semibold text-[#B45309]">
            Nova partida · Casa GO · 0 pontos
          </p>
          <h2 className="font-display text-xl sm:text-[22px] font-bold text-[#2B2118] mt-0.5 leading-snug">
            Pronto para explorar a ilha?
          </h2>
          <p className="text-xs sm:text-[13px] text-[#6B5B4B] mt-1">
            {roomTitle} — todos começam juntos na casa inicial.
          </p>
        </div>

        {/* 3-Step Compact Flow Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium text-[#5C4B3B] border-y border-[#E5D6BE]/80 py-2.5">
          <span>
            <strong className="text-[#9A4A07]">1.</strong> Role o dado âmbar
          </span>
          <span className="text-[#C9B79C]" aria-hidden="true">
            ·
          </span>
          <span>
            <strong className="text-[#9A4A07]">2.</strong> Mascote salta na trilha
          </span>
          <span className="text-[#C9B79C]" aria-hidden="true">
            ·
          </span>
          <span>
            <strong className="text-[#9A4A07]">3.</strong> Resolva o desafio ao lado
          </span>
        </div>

        {/* Step A: Choose Your Collectible Mascot */}
        {me && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#3D3024]">
                Escolha seu mascote ({me.displayName.split(' ')[0]})
              </span>
              <span className="text-[11px] text-[#85725F]">
                {getMascotMeta(me.avatarStyle).name}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {COLLECTIBLE_MASCOTS.map((m) => {
                const isSelected = resolveMascotId(me.avatarStyle) === m.id;
                const portrait = sprites[m.id]?.portraitUrl;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMyMascot(m.accentHex, m.id)}
                    className={`rounded-2xl border p-2 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#D97706] bg-[#FFF7E6] shadow-xs ring-2 ring-[#F59E0B]/40 -translate-y-0.5'
                        : 'border-[#E5D6BE] bg-[#FFFDF8]/90 hover:bg-[#FAF2E4]'
                    }`}
                  >
                    <span className="w-11 h-11 rounded-xl overflow-hidden bg-[#F7EBD5] border border-white flex items-center justify-center shrink-0">
                      {portrait ? (
                        <img
                          src={portrait}
                          alt={m.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xl">{m.emoji}</span>
                      )}
                    </span>
                    <span className="text-[11px] font-bold text-[#2B2118] whitespace-nowrap">
                      {m.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step B: Choose or Draw Who Starts First */}
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-bold text-[#3D3024]">Quem inicia a partida?</span>
            {participants.length > 1 && (
              <button
                type="button"
                disabled={shuffling}
                onClick={handleShuffleStarter}
                className="inline-flex items-center gap-1 rounded-full bg-[#F5ECDC] hover:bg-[#FDE68A]/70 px-2.5 py-1 text-[11px] font-semibold text-[#8A4B08] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Shuffle className={`w-3 h-3 ${shuffling ? 'animate-spin' : ''}`} />
                {shuffling ? 'Sorteando...' : 'Sortear'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {participants.map((p) => {
              const isStarter = p.uid === selectedStarter?.uid;
              const mId = resolveMascotId(p.avatarStyle);
              const mMeta = getMascotMeta(p.avatarStyle);
              const portrait = sprites[mId]?.portraitUrl;
              return (
                <button
                  key={p.uid}
                  type="button"
                  disabled={shuffling}
                  onClick={() => setStarterUid(p.uid)}
                  className={`rounded-2xl border px-3 py-2 flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                    isStarter
                      ? 'border-[#D97706] bg-[#FFF7E6] ring-2 ring-[#F59E0B]/45 shadow-xs'
                      : 'border-[#E5D6BE] bg-[#FFFDF8]/90 hover:bg-[#FAF2E4]'
                  }`}
                >
                  <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#F7EBD5] border border-white flex items-center justify-center shrink-0">
                    {portrait ? (
                      <img
                        src={portrait}
                        alt={mMeta.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-base">{mMeta.emoji}</span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#2B2118] truncate">
                      {p.displayName}
                    </div>
                    <div className="text-[11px] text-[#7A6855] truncate">
                      {isStarter ? 'Começa jogando' : p.role === 'teacher' ? 'Professor' : 'Aluno'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs text-[#6B5B4B] min-w-0">
            <Dices className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            <span className="truncate">
              Primeiro turno: <strong className="text-[#2B2118]">{selectedStarter?.displayName.split(' ')[0]}</strong>
            </span>
          </div>

          <button
            type="button"
            disabled={shuffling}
            onClick={() => selectedStarter && onStartMatch(selectedStarter.uid)}
            className="tactile-roll-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs sm:text-sm font-display font-bold text-[#FFFDF7] cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Começar Partida
          </button>
        </div>
      </div>
    </div>
  );
};
