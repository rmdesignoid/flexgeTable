import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { ChallengeMode, ParticipantData, RoleplayHotspot, TrailTile } from '../types';
import {
  playCardFlipSound,
  playGentleWrongSound,
  playSuccessSound,
  speakEnglish,
  type TtsAccent,
} from '../lib/audio';
import {
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';

type ChallengeOutcome = 'answering' | 'correct' | 'gentle_miss';

interface ChallengePanelProps {
  tile?: TrailTile | null;
  hotspot?: RoleplayHotspot | null;
  revealed: boolean;
  isTeacher: boolean;
  canInteract: boolean;
  activeTurnPlayer?: ParticipantData | null;
  accent: TtsAccent;
  speechRate: number;
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  /** Which side of the desktop viewport the focused mascot is standing on */
  anchorSide: 'left' | 'right';
  onClose: () => void;
  onToggleReveal: () => void;
  onAwardPoints: (uid: string, delta: number, sticker?: string, silentFx?: boolean) => void;
  onTriggerSticker?: (stickerId: string) => void;
  onApplyTileMove?: (uid: string, delta: number) => void;
  onFinishTurn: (bonusMoveDelta?: number) => void;
  onCelebrate: () => void;
}

function getMissionAccent(tile?: TrailTile | null, hotspot?: RoleplayHotspot | null) {
  if (hotspot) {
    return {
      icon: '💬',
      badge: 'Diálogo',
      headerBg: 'from-[#FEF3C7] via-[#FDE68A]/70 to-[#FFFBF2]',
    };
  }
  switch (tile?.type) {
    case 'start':
      return { icon: '🏁', badge: 'Início', headerBg: 'from-[#DCFCE7]/90 via-[#FEF3C7]/60 to-[#FFFBF2]' };
    case 'finish':
      return { icon: '🏆', badge: 'Chegada!', headerBg: 'from-[#FEF08A] via-[#FCD34D]/65 to-[#FFFBF2]' };
    case 'bonus':
    case 'surprise':
      return { icon: '✨', badge: 'Surpresa', headerBg: 'from-[#FEF3C7] via-[#FDBA74]/45 to-[#FFFBF2]' };
    case 'advance':
      return { icon: '🚀', badge: 'Atalho da Sorte!', headerBg: 'from-[#E0F2FE] via-[#BAE6FD]/55 to-[#FFFBF2]' };
    case 'back':
      return { icon: '🌀', badge: 'Desafio Extra', headerBg: 'from-[#FFEDD5] via-[#FED7AA]/55 to-[#FFFBF2]' };
    case 'pronunciation':
      return { icon: '🗣️', badge: 'Pronúncia', headerBg: 'from-[#E0F2FE] via-[#BAE6FD]/45 to-[#FFFBF2]' };
    default:
      return { icon: '⭐', badge: tile?.category || 'Missão', headerBg: 'from-[#FEF3C7] via-[#FDE68A]/55 to-[#FFFBF2]' };
  }
}

export const ChallengePanel: React.FC<ChallengePanelProps> = ({
  tile,
  hotspot,
  revealed,
  isTeacher,
  canInteract,
  activeTurnPlayer,
  accent,
  speechRate,
  sprites,
  anchorSide,
  onClose,
  onToggleReveal,
  onAwardPoints,
  onTriggerSticker,
  onApplyTileMove,
  onFinishTurn,
  onCelebrate,
}) => {
  const source = tile || hotspot;
  const itemKey = tile?.id || hotspot?.id || '';

  const effectiveMode: ChallengeMode = useMemo(() => {
    if (source?.challengeMode) return source.challengeMode;
    if (source?.options && source.options.length >= 2) return 'mcq';
    if (source?.wordBank && source.wordBank.length >= 2) return 'sentence';
    return 'written';
  }, [source]);

  const [outcome, setOutcome] = useState<ChallengeOutcome>('answering');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [chosenWordIndices, setChosenWordIndices] = useState<number[]>([]);
  const [writtenAnswer, setWrittenAnswer] = useState('');
  const [hintStep, setHintStep] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [celebrateCard, setCelebrateCard] = useState(false);
  const [teacherOpen, setTeacherOpen] = useState(false);
  const rewardedRef = useRef(false);

  useEffect(() => {
    setOutcome('answering');
    setSelectedOption(null);
    setChosenWordIndices([]);
    setWrittenAnswer('');
    setHintStep(0);
    setSpeaking(false);
    setCelebrateCard(false);
    setTeacherOpen(false);
    rewardedRef.current = false;
  }, [itemKey]);

  const progressiveHints: string[] = useMemo(() => {
    if (!source) return [];
    if (source.hints && source.hints.length > 0) return source.hints;
    const baseHint = tile ? tile.hint : hotspot?.twist || '';
    const answerClue = tile?.answer || source.expectedSentence || '';
    return [baseHint, answerClue].filter(Boolean);
  }, [source, tile, hotspot]);

  if (!source) return null;

  const missionTheme = getMissionAccent(tile, hotspot);
  const title = tile ? (tile.index === 0 ? 'Casa GO' : `Casa ${tile.index + 1}`) : hotspot!.title;
  const prompt = source.prompt;
  const audioText = source.audioText;
  const options = source.options || [];
  const correctIdx = source.correctOptionIndex ?? 0;
  const wordBank = source.wordBank || [];
  const expectedSentence = source.expectedSentence || '';
  const answerText = tile ? tile.answer : expectedSentence || hotspot!.expressions.join(' / ');
  const tilePoints = tile ? tile.points : 10;
  const positiveBonusMove = tile && tile.moveDelta && tile.moveDelta > 0 ? tile.moveDelta : 0;

  const playerMascotId = activeTurnPlayer ? resolveMascotId(activeTurnPlayer.avatarStyle) : 'cat';
  const playerMascotMeta = getMascotMeta(activeTurnPlayer?.avatarStyle);
  const playerPortrait = sprites[playerMascotId]?.portraitUrl;

  const triggerWinCelebration = () => {
    setOutcome('correct');
    setCelebrateCard(true);
    if (activeTurnPlayer && tilePoints > 0 && !rewardedRef.current) {
      rewardedRef.current = true;
      onAwardPoints(activeTurnPlayer.uid, tilePoints, undefined, true);
    }
    if (onTriggerSticker) {
      onTriggerSticker(positiveBonusMove > 0 ? 'rocket' : 'star');
    } else {
      playSuccessSound();
      onCelebrate();
    }
    window.setTimeout(() => setCelebrateCard(false), 1800);
  };

  const triggerGentleMiss = () => {
    setOutcome('gentle_miss');
    playGentleWrongSound();
  };

  const handleListen = (text = audioText) => {
    setSpeaking(true);
    speakEnglish(text, accent, speechRate, () => setSpeaking(false));
  };

  const handlePickOption = (idx: number) => {
    if (outcome !== 'answering' || !canInteract) return;
    setSelectedOption(idx);
    if (idx === correctIdx) {
      triggerWinCelebration();
    } else {
      triggerGentleMiss();
    }
  };

  const handleAddWord = (bankIndex: number) => {
    if (outcome !== 'answering' || !canInteract || chosenWordIndices.includes(bankIndex)) return;
    playCardFlipSound();
    setChosenWordIndices((prev) => [...prev, bankIndex]);
  };

  const handleRemoveWord = (posIndex: number) => {
    if (outcome !== 'answering' || !canInteract) return;
    playCardFlipSound();
    setChosenWordIndices((prev) => prev.filter((_, i) => i !== posIndex));
  };

  const handleCheckSentence = () => {
    if (outcome !== 'answering' || !canInteract) return;
    const built = chosenWordIndices.map((i) => wordBank[i]).join(' ').trim();
    const normalize = (s: string) =>
      s.toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
    if (normalize(built) === normalize(expectedSentence)) {
      triggerWinCelebration();
    } else {
      triggerGentleMiss();
    }
  };

  // Position the card directly beside the focused mascot on desktop, and cleanly below on mobile
  const desktopSidePosition =
    anchorSide === 'left'
      ? 'md:left-[calc(27vw+74px)] md:right-auto'
      : 'md:right-[calc(27vw+74px)] md:left-auto';

  return (
    <aside
      role="dialog"
      aria-label={`Missão ${title}`}
      className={`animate-popover-in fixed z-30 bottom-[76px] left-1/2 -translate-x-1/2 w-[calc(100vw-24px)] max-h-[58vh] md:bottom-auto md:top-1/2 md:-translate-y-1/2 md:translate-x-0 md:w-[min(436px,46vw)] md:max-h-[calc(100vh-148px)] ${desktopSidePosition}`}
    >
      {/* Storybook Speech Pointer Connecting the Card Visually to the Focused Mascot */}
      <div
        aria-hidden="true"
        className={`hidden md:block absolute top-1/2 -translate-y-1/2 w-5 h-5 rotate-45 bg-[#FFFBF2] border-[#E5C996] z-0 ${
          anchorSide === 'left'
            ? '-left-2.5 border-l-2 border-b-2'
            : '-right-2.5 border-r-2 border-t-2'
        }`}
      />
      <div
        aria-hidden="true"
        className="md:hidden absolute -top-2.5 left-1/2 -translate-x-1/2 w-5 h-5 rotate-45 bg-[#FEF3C7] border-l-2 border-t-2 border-[#E5C996] z-0"
      />

      {/* Main Warm Golden Hour Mission Card */}
      <div
        className={`relative z-10 w-full max-h-[inherit] rounded-[28px] bg-[#FFFBF2]/97 backdrop-blur-md border-2 border-[#E5C996] shadow-[0_24px_54px_-14px_rgba(43,30,16,0.38)] flex flex-col overflow-hidden ${
          celebrateCard ? 'fx-card-celebrate' : ''
        }`}
      >
        {/* Thematic Storybook Mission Header */}
        <div
          className={`px-5 pt-4 pb-3.5 bg-gradient-to-b ${missionTheme.headerBg} border-b border-[#EBD9BA]/80 flex items-center justify-between gap-3 shrink-0`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {activeTurnPlayer ? (
              <span className="w-11 h-11 rounded-2xl overflow-hidden bg-[#F7EBD5] border-2 border-[#FFFDF8] shadow-sm flex items-center justify-center shrink-0">
                {playerPortrait ? (
                  <img
                    src={playerPortrait}
                    alt={playerMascotMeta.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xl">{playerMascotMeta.emoji}</span>
                )}
              </span>
            ) : (
              <span className="w-11 h-11 rounded-2xl bg-[#FFFDF8] border-2 border-[#F3DCAD] shadow-sm flex items-center justify-center text-2xl shrink-0">
                {missionTheme.icon}
              </span>
            )}

            <div className="min-w-0">
              <p className="text-xs font-bold text-[#9A4A07] flex items-center gap-1.5">
                <span>{missionTheme.icon}</span>
                <span className="truncate">{missionTheme.badge}</span>
                {activeTurnPlayer && (
                  <>
                    <span className="text-[#D4B88E]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[#6B5B4B] font-semibold truncate">
                      {activeTurnPlayer.displayName.split(' ')[0]}
                    </span>
                  </>
                )}
              </p>
              <h2 className="font-display text-xl font-extrabold text-[#2B2118] truncate leading-tight">
                {title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Voltar para o tabuleiro"
            className="w-9 h-9 rounded-full bg-[#FFFDF8]/90 border border-[#E5D4B8] flex items-center justify-center text-[#6B5B4B] hover:bg-[#F7EFE0] hover:text-[#2B2118] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Scrollable Mission Body */}
        <div className="overflow-y-auto thin-scroll px-5 py-4 space-y-4">
          {/* Prompt + Big Friendly Audio & Hint Controls */}
          <div className="space-y-3">
            <p className="text-[16px] sm:text-[17px] leading-snug font-semibold text-[#2B2118]">
              {prompt}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleListen(audioText)}
                className={`toy-btn-cream min-h-[44px] rounded-2xl px-4 py-2 inline-flex items-center gap-2 text-sm font-bold cursor-pointer ${
                  speaking ? 'ring-2 ring-[#F59E0B] text-[#9A4A07]' : ''
                }`}
              >
                <Volume2 className={`w-4 h-4 text-[#D97706] ${speaking ? 'animate-pulse' : ''}`} />
                <span>{speaking ? 'Ouvindo...' : `Ouvir (${accent === 'en-US' ? 'US' : 'UK'})`}</span>
              </button>

              {progressiveHints.length > 0 && outcome === 'answering' && (
                <button
                  type="button"
                  onClick={() => setHintStep((s) => (s < progressiveHints.length ? s + 1 : 0))}
                  className="min-h-[44px] rounded-2xl border border-[#F3D18E] bg-[#FEF8E2] hover:bg-[#FEF0C2] px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#9A4A07] transition-colors cursor-pointer"
                >
                  <Lightbulb className="w-4 h-4 text-[#D97706]" />
                  <span>
                    {hintStep === 0
                      ? 'Pista mágica'
                      : hintStep < progressiveHints.length
                        ? `Mais pista (${hintStep}/${progressiveHints.length})`
                        : 'Esconder pista'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Progressive Hint Slip */}
          {hintStep > 0 && outcome === 'answering' && (
            <div className="animate-dock-pop rounded-2xl bg-[#FEF7DE] border border-[#F3D18E] p-3.5 space-y-1.5">
              {progressiveHints.slice(0, hintStep).map((h, i) => (
                <p key={i} className="text-xs sm:text-[13px] font-medium text-[#7C410A] leading-relaxed">
                  <strong className="font-bold">💡 Pista {i + 1}:</strong> {h}
                </p>
              ))}
            </div>
          )}

          {/* Roleplay Useful Phrases */}
          {hotspot && hotspot.expressions.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#7A6855]">
                Frases para usar ({hotspot.roleA} & {hotspot.roleB}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {hotspot.expressions.slice(0, 3).map((expr, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleListen(expr)}
                    className="rounded-xl border border-[#E5D6BE] bg-[#FFFDF8] hover:bg-[#FFF5DF] px-3 py-2 text-xs font-semibold text-[#3D2E20] inline-flex items-center gap-1.5 cursor-pointer text-left"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <span>{expr}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* MODE 1: Playful Big Multiple-Choice Cards (Zero Harsh Red on Miss!) */}
          {effectiveMode === 'mcq' && options.length > 0 && (
            <div className="space-y-2.5">
              {options.map((opt, idx) => {
                const isPicked = selectedOption === idx;
                const isCorrect = idx === correctIdx;
                const finished = outcome !== 'answering';

                let cardCls =
                  'bg-[#FFFDF8] border-[#E5D4B8] text-[#2B2118] hover:bg-[#FFF6E5] hover:border-[#F59E0B] shadow-[0_3px_0_#E2CFAF]';
                if (finished && isCorrect) {
                  cardCls =
                    'bg-[#ECFDF5] border-[#10B981] text-[#065F46] shadow-[0_3px_0_#059669]';
                } else if (finished && isPicked && !isCorrect) {
                  // Warm, soft amber/cream — never scary red!
                  cardCls =
                    'bg-[#FFF7E6] border-[#F59E0B] text-[#78350F] shadow-[0_2px_0_#D97706]';
                } else if (finished) {
                  cardCls = 'bg-[#FAF5EB] border-[#EAE0CF] text-[#8B7B68] opacity-65';
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={finished || !canInteract}
                    onClick={() => handlePickOption(idx)}
                    className={`w-full min-h-[52px] rounded-2xl border-2 px-3.5 py-2.5 flex items-center gap-3 text-left text-sm font-bold transition-all ${
                      finished ? 'cursor-default' : 'cursor-pointer active:translate-y-0.5'
                    } ${cardCls}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-display text-sm font-extrabold shrink-0 ${
                        finished && isCorrect
                          ? 'bg-[#10B981] text-white'
                          : finished && isPicked && !isCorrect
                            ? 'bg-[#F59E0B] text-white'
                            : 'bg-[#F5E9D3] text-[#7A4B16]'
                      }`}
                    >
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span className="flex-1 leading-snug">{opt}</span>
                    {finished && isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* MODE 2: Tactile Sentence Builder Blocks */}
          {effectiveMode === 'sentence' && wordBank.length > 0 && (
            <div className="space-y-3">
              <div
                className={`min-h-[60px] rounded-2xl border-2 border-dashed p-3 flex flex-wrap gap-2 items-center transition-colors ${
                  outcome === 'correct'
                    ? 'border-[#10B981] bg-[#ECFDF5]'
                    : outcome === 'gentle_miss'
                      ? 'border-[#F59E0B] bg-[#FFF7E6]'
                      : 'border-[#DFC9A4] bg-[#FCF6E8]'
                }`}
              >
                {chosenWordIndices.length === 0 ? (
                  <span className="text-xs font-medium text-[#8B7760]">
                    Toque nas palavras abaixo na ordem certa...
                  </span>
                ) : (
                  chosenWordIndices.map((bankIdx, pos) => (
                    <button
                      key={`${bankIdx}-${pos}`}
                      type="button"
                      disabled={outcome !== 'answering'}
                      onClick={() => handleRemoveWord(pos)}
                      className="toy-btn-amber rounded-xl px-3.5 py-2 text-sm font-bold cursor-pointer disabled:cursor-default"
                    >
                      {wordBank[bankIdx]}
                    </button>
                  ))
                )}
              </div>

              {outcome === 'answering' && (
                <>
                  <div className="flex flex-wrap gap-2">
                    {wordBank.map((word, idx) => {
                      const used = chosenWordIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={used || !canInteract}
                          onClick={() => handleAddWord(idx)}
                          className={`rounded-xl px-3.5 py-2 text-sm font-bold transition-all cursor-pointer ${
                            used
                              ? 'opacity-30 bg-[#EFE4CE] text-[#8B7760] cursor-not-allowed'
                              : 'toy-btn-cream'
                          }`}
                        >
                          {word}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={chosenWordIndices.length === 0 || !canInteract}
                      onClick={handleCheckSentence}
                      className="toy-btn-green flex-1 min-h-[46px] rounded-2xl px-4 py-2 text-sm font-display font-bold cursor-pointer disabled:opacity-45"
                    >
                      Conferir frase
                    </button>
                    <button
                      type="button"
                      onClick={() => setChosenWordIndices([])}
                      aria-label="Limpar palavras"
                      className="toy-btn-cream w-12 h-[46px] rounded-2xl flex items-center justify-center cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* MODE 3: Clean Friendly Oral / Written Area */}
          {effectiveMode === 'written' && outcome === 'answering' && (
            <textarea
              rows={2}
              value={writtenAnswer}
              onChange={(e) => setWrittenAnswer(e.target.value)}
              placeholder="Fale em voz alta ou escreva sua frase aqui..."
              className="w-full rounded-2xl border-2 border-[#E5D4B8] bg-[#FFFDF8] px-4 py-3 text-sm font-medium text-[#2B2118] placeholder:text-[#9E8B75] focus:outline-none focus:border-[#D97706] resize-none"
            />
          )}

          {/* JOYFUL CELEBRATION BANNER (When Correct!) */}
          {outcome === 'correct' && (
            <div className="animate-dock-pop rounded-2xl bg-[#ECFDF5] border-2 border-[#6EE7B7] p-3.5 text-center space-y-1">
              <p className="font-display text-base font-extrabold text-[#047857]">
                🎉 Mandou muito bem!{tilePoints > 0 ? ` +${tilePoints} pts!` : ''}
              </p>
              {positiveBonusMove > 0 && (
                <p className="text-xs font-bold text-[#0369A1]">
                  🚀 Bônus desbloqueado: seu mascote vai avançar +{positiveBonusMove} casas!
                </p>
              )}
              {source.explanation && (
                <p className="text-xs font-medium text-[#065F46]">{source.explanation}</p>
              )}
            </div>
          )}

          {/* WARM GENTLE ENCOURAGEMENT BANNER (When Missed — Light & Positive!) */}
          {outcome === 'gentle_miss' && (
            <div className="animate-dock-pop rounded-2xl bg-[#FFF7E6] border-2 border-[#F59E0B]/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="font-display text-sm font-extrabold text-[#9A4A07]">
                  💛 Quase lá! Boa tentativa!
                </p>
                {answerText && (
                  <button
                    type="button"
                    onClick={() => handleListen(expectedSentence || answerText)}
                    className="rounded-xl bg-[#FFFDF8] border border-[#E5D4B8] px-2.5 py-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#9A4A07] hover:bg-[#FEF3C7] cursor-pointer"
                  >
                    <Volume2 className="w-3 h-3 text-[#D97706]" />
                    Ouvir
                  </button>
                )}
              </div>
              {answerText && (
                <p className="text-xs sm:text-[13px] font-bold text-[#065F46] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-3 py-2">
                  ✨ Resposta certinha: {answerText}
                </p>
              )}
              <p className="text-xs font-medium text-[#7C410A]">
                {source.explanation || 'Tudo bem errar aprendendo! Na próxima rodada você brilha.'}
              </p>
            </div>
          )}

          {/* Revealed Answer Slip (when teacher manually toggles answer while answering) */}
          {revealed && answerText && outcome === 'answering' && (
            <div className="animate-dock-pop rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] p-3.5">
              <p className="text-[11px] font-bold text-[#047857]">Resposta sugerida</p>
              <p className="text-sm font-bold text-[#064E3B] mt-0.5">{answerText}</p>
            </div>
          )}
        </div>

        {/* Playful Footer: Smart Action Flow + Discreet Collapsible Teacher Extras */}
        <div className="px-5 py-3.5 bg-[#FAF2E3]/92 border-t border-[#EBD9BA] space-y-2.5 shrink-0">
          {/* Primary Kid-Friendly Action Row Based on Outcome & Mode */}
          {outcome === 'correct' && (
            <button
              type="button"
              onClick={() => onFinishTurn(positiveBonusMove)}
              className="toy-btn-green w-full min-h-[50px] rounded-2xl px-4 py-2.5 inline-flex items-center justify-center gap-2 font-display text-sm sm:text-base font-extrabold cursor-pointer"
            >
              <span>
                {positiveBonusMove > 0
                  ? `Avançar +${positiveBonusMove} casas e próximo turno`
                  : 'Próximo turno'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {outcome === 'gentle_miss' && (
            <button
              type="button"
              onClick={() => onFinishTurn(0)}
              className="toy-btn-amber w-full min-h-[50px] rounded-2xl px-4 py-2.5 inline-flex items-center justify-center gap-2 font-display text-sm sm:text-base font-extrabold cursor-pointer"
            >
              <span>Tudo bem! Passar turno</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          {outcome === 'answering' && effectiveMode === 'written' && (
            <div className="flex items-center gap-2">
              {tilePoints > 0 && canInteract ? (
                <>
                  <button
                    type="button"
                    onClick={triggerWinCelebration}
                    className="toy-btn-green flex-1 min-h-[48px] rounded-2xl px-3.5 py-2.5 inline-flex items-center justify-center gap-1.5 font-display text-sm font-extrabold cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Mandou bem! (+{tilePoints})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onFinishTurn(0)}
                    className="toy-btn-cream min-h-[48px] rounded-2xl px-3.5 py-2.5 font-display text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    Passar turno
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onFinishTurn(0)}
                  className="toy-btn-amber w-full min-h-[48px] rounded-2xl px-4 py-2.5 inline-flex items-center justify-center gap-2 font-display text-sm sm:text-base font-extrabold cursor-pointer"
                >
                  <span>Pronto! Próximo turno</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {outcome === 'answering' && effectiveMode !== 'written' && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#7A6855]">
                Escolha a resposta para completar a rodada!
              </p>
              <button
                type="button"
                onClick={() => onFinishTurn(0)}
                className="text-xs font-bold text-[#9A4A07] hover:underline cursor-pointer whitespace-nowrap"
              >
                Pular turno →
              </button>
            </div>
          )}

          {/* Discreet Collapsible Teacher Extras */}
          {isTeacher && (
            <div className="pt-1 border-t border-[#EBD9BA]/70">
              <button
                type="button"
                onClick={() => setTeacherOpen((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-[#7A6855] hover:text-[#2B2118] py-0.5 cursor-pointer"
              >
                <span>Opções do professor</span>
                {teacherOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {teacherOpen && (
                <div className="animate-dock-pop mt-2 grid grid-cols-3 gap-2">
                  {activeTurnPlayer && (
                    <>
                      <button
                        type="button"
                        onClick={() => onAwardPoints(activeTurnPlayer.uid, tilePoints || 10)}
                        className="toy-btn-green min-h-[38px] rounded-xl px-2 py-1 inline-flex items-center justify-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Award className="w-3.5 h-3.5" />
                        +{tilePoints || 10} pts
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onAwardPoints(activeTurnPlayer.uid, 5, '⭐');
                          onTriggerSticker?.('star');
                        }}
                        className="toy-btn-cream min-h-[38px] rounded-xl px-2 py-1 inline-flex items-center justify-center gap-1 text-xs font-bold text-[#9A4A07] cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                        Estrela
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={onToggleReveal}
                    className="toy-btn-cream min-h-[38px] rounded-xl px-2 py-1 inline-flex items-center justify-center gap-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {revealed ? 'Ocultar' : 'Gabarito'}
                  </button>
                  {tile && tile.moveDelta && tile.moveDelta !== 0 && activeTurnPlayer && onApplyTileMove && (
                    <button
                      type="button"
                      onClick={() => onApplyTileMove(activeTurnPlayer.uid, tile.moveDelta!)}
                      className="col-span-3 toy-btn-cream min-h-[38px] rounded-xl px-2 py-1 text-xs font-bold text-[#9A4A07] cursor-pointer"
                    >
                      {tile.moveDelta > 0
                        ? `🚀 Avançar +${tile.moveDelta} casas agora`
                        : `↩️ Voltar ${Math.abs(tile.moveDelta)} casa (opcional)`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
