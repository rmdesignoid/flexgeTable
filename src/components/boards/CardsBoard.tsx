import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import type { BoardData, CardEntry, CardsMode, ParticipantData } from '../../types';
import {
  playCardFlipSound,
  playGentleWrongSound,
  playSuccessSound,
  speakEnglish,
  type TtsAccent,
} from '../../lib/audio';
import { generateId } from '../../data/presets';
import {
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../../lib/mascotSprites';
import memoryWoodenTableImg from '../../assets/images/memory_wooden_table_diorama_1797856157566.jpg';

interface CardsBoardProps {
  board: BoardData;
  isTeacher: boolean;
  canInteract: boolean;
  accent: TtsAccent;
  activeTurnPlayer?: ParticipantData | null;
  sprites?: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onUpdateBoard: (updates: Partial<BoardData>) => void;
  onAwardPoints?: (uid: string, delta: number, silentFx?: boolean) => void;
  onAdvanceTurn?: () => void;
  onCelebrate: () => void;
}

export const CardsBoard: React.FC<CardsBoardProps> = ({
  board,
  isTeacher,
  canInteract,
  accent,
  activeTurnPlayer,
  sprites,
  onUpdateBoard,
  onAwardPoints,
  onAdvanceTurn,
  onCelebrate,
}) => {
  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [dealWaveKey, setDealWaveKey] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFront, setNewFront] = useState('');
  const [newMatch, setNewMatch] = useState('');
  const [newBack, setNewBack] = useState('');
  const [newExample, setNewExample] = useState('');
  const [newEmoji, setNewEmoji] = useState('💡');

  // Rich tactile animation feedback states
  const [mismatchCardIds, setMismatchCardIds] = useState<string[]>([]);
  const [recentMatchPairId, setRecentMatchPairId] = useState<string | null>(null);
  const [matchPointsPopId, setMatchPointsPopId] = useState<string | null>(null);
  const [streakCount, setStreakCount] = useState(0);

  const mismatchTimerRef = useRef<number | null>(null);
  const matchFxTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
      if (matchFxTimerRef.current) window.clearTimeout(matchFxTimerRef.current);
    };
  }, []);

  // Flashcards use only 'prompt' side cards (1 per pair)
  const flashcardDeck = useMemo(
    () => board.cards.filter((c) => c.side === 'prompt'),
    [board.cards]
  );

  // Memory cards deterministically shuffled by seed so pairs are nicely spread across the wooden table
  const memoryCards = useMemo(() => {
    const arr = [...board.cards];
    let s = (shuffleSeed + 1) * 9973;
    for (let i = arr.length - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [board.cards, shuffleSeed]);

  const currentCardIdx = Math.min(
    Math.max(0, board.activeCardIndex),
    Math.max(0, flashcardDeck.length - 1)
  );
  const activeFlashcard = flashcardDeck[currentCardIdx];
  const matchedSet = new Set(board.matchedPairIds);
  const flippedSet = new Set(board.flippedCardIds);
  const mismatchSet = new Set(mismatchCardIds);
  const isResolvingMismatch = mismatchCardIds.length > 0;

  const activeMascotId = activeTurnPlayer ? resolveMascotId(activeTurnPlayer.avatarStyle) : 'cat';
  const activeMascotPortrait = sprites?.[activeMascotId]?.portraitUrl;
  const activeMascotMeta = activeTurnPlayer ? getMascotMeta(activeTurnPlayer.avatarStyle) : null;

  const handleModeSwitch = (mode: CardsMode) => {
    if (!canInteract && !isTeacher) return;
    if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
    setMismatchCardIds([]);
    playCardFlipSound();
    onUpdateBoard({
      cardsMode: mode,
      flippedCardIds: [],
      flashcardFlipped: false,
    });
  };

  const handleMemoryFlip = (card: CardEntry) => {
    if (!canInteract || isResolvingMismatch) return;
    if (matchedSet.has(card.pairId) || flippedSet.has(card.id)) return;

    playCardFlipSound();
    // Auto-pronounce the simple English word clearly for kids
    speakEnglish(card.audioText || card.front, accent, 0.9);

    if (board.flippedCardIds.length >= 2) {
      onUpdateBoard({ flippedCardIds: [card.id] });
      return;
    }

    const nextFlipped = [...board.flippedCardIds, card.id];

    if (nextFlipped.length === 2) {
      const first = board.cards.find((c) => c.id === nextFlipped[0]);
      if (first && first.pairId === card.pairId) {
        const nextMatched = Array.from(new Set([...board.matchedPairIds, card.pairId]));
        playSuccessSound();
        onCelebrate();
        setStreakCount((s) => s + 1);
        setRecentMatchPairId(card.pairId);
        setMatchPointsPopId(card.id);
        if (matchFxTimerRef.current) window.clearTimeout(matchFxTimerRef.current);
        matchFxTimerRef.current = window.setTimeout(() => {
          setRecentMatchPairId(null);
          setMatchPointsPopId(null);
        }, 1200);

        if (activeTurnPlayer && onAwardPoints) {
          onAwardPoints(activeTurnPlayer.uid, 10, true);
        }

        onUpdateBoard({
          matchedPairIds: nextMatched,
          flippedCardIds: [],
        });
      } else {
        setStreakCount(0);
        onUpdateBoard({ flippedCardIds: nextFlipped });
        // Let the student read both cards briefly, then shake gently, flip back, and advance turn
        if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
        mismatchTimerRef.current = window.setTimeout(() => {
          playGentleWrongSound();
          setMismatchCardIds(nextFlipped);
          mismatchTimerRef.current = window.setTimeout(() => {
            setMismatchCardIds([]);
            onUpdateBoard({ flippedCardIds: [] });
            onAdvanceTurn?.();
          }, 560);
        }, 580);
      }
    } else {
      onUpdateBoard({ flippedCardIds: nextFlipped });
    }
  };

  const handleResetMemory = () => {
    if (mismatchTimerRef.current) window.clearTimeout(mismatchTimerRef.current);
    if (matchFxTimerRef.current) window.clearTimeout(matchFxTimerRef.current);
    setMismatchCardIds([]);
    setRecentMatchPairId(null);
    setMatchPointsPopId(null);
    setStreakCount(0);
    setShuffleSeed((s) => s + 1);
    setDealWaveKey((k) => k + 1);
    playCardFlipSound();
    onUpdateBoard({
      matchedPairIds: [],
      flippedCardIds: [],
    });
  };

  const handleAddPair = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const pairId = generateId('pair');
    const matchLabel = newMatch.trim() || newBack.trim().slice(0, 32);
    const added: CardEntry[] = [
      {
        id: generateId('ca'),
        pairId,
        front: newFront.trim().slice(0, 60),
        back: newBack.trim().slice(0, 120),
        example: newExample.trim().slice(0, 160),
        hint: 'Custom card',
        category: 'Vocabulary',
        audioText: `${newFront.trim()}. ${newExample.trim()}`,
        emoji: newEmoji.trim() || '⭐',
        side: 'prompt',
      },
      {
        id: generateId('cb'),
        pairId,
        front: matchLabel.slice(0, 60),
        back: newFront.trim().slice(0, 60),
        example: newExample.trim().slice(0, 160),
        hint: newBack.trim().slice(0, 60),
        category: 'Vocabulary',
        audioText: matchLabel,
        emoji: newEmoji.trim() || '⭐',
        side: 'match',
      },
    ];
    onUpdateBoard({ cards: [...board.cards, ...added].slice(0, 40) });
    setNewFront('');
    setNewMatch('');
    setNewBack('');
    setNewExample('');
    setShowAddForm(false);
    setDealWaveKey((k) => k + 1);
  };

  const handleDeletePair = (pairId: string) => {
    onUpdateBoard({
      cards: board.cards.filter((c) => c.pairId !== pairId),
      matchedPairIds: board.matchedPairIds.filter((id) => id !== pairId),
      flippedCardIds: [],
      activeCardIndex: 0,
    });
  };

  const totalPairs = flashcardDeck.length;
  const allMatched = totalPairs > 0 && matchedSet.size === totalPairs;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#5FA7B3] select-none">
      {/* FULL-BLEED 3D TOY DIORAMA HANDCRAFTED WOODEN TABLE OVER SUNLIT ISLAND */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#7CCAC8] via-[#C69356] to-[#5FA7B3]"
      />
      <img
        src={memoryWoodenTableImg}
        alt="Mesa de madeira artesanal 3D sobre a ilha ensolarada para o Jogo da Memória"
        referrerPolicy="no-referrer"
        draggable={false}
        className="absolute inset-0 h-full w-full object-cover object-center"
      />

      {/* Soft Warm Golden-Hour Atmosphere & Readability Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 54%, rgba(62, 34, 12, 0.14) 0%, rgba(36, 20, 8, 0.24) 68%, rgba(24, 15, 8, 0.42) 100%)',
        }}
      />

      {/* Subtle Ambient Lighthouse Lantern Pulse & Living Horizon Clouds */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="storybook-lantern-pulse absolute rounded-full"
          style={{
            left: '66.2%',
            top: '5.8%',
            width: 68,
            height: 68,
            background:
              'radial-gradient(circle, rgba(255, 240, 178, 0.72) 0%, rgba(251, 191, 36, 0.25) 45%, rgba(251, 191, 36, 0) 75%)',
          }}
        />
        <div
          className="fg-cloud-glide absolute top-[5%] left-0 w-44 h-12 rounded-full bg-[#FFFDF7]/25 blur-xl"
          style={{ animationDuration: '60s', animationDelay: '-14s' }}
        />
        <div
          className="fg-cloud-glide absolute top-[11%] left-0 w-52 h-14 rounded-full bg-[#FFFDF7]/20 blur-2xl"
          style={{ animationDuration: '76s', animationDelay: '-42s' }}
        />
      </div>

      {/* SCROLLABLE INTERACTIVE TABLETOP STAGE */}
      <div className="relative z-10 flex flex-col h-full w-full overflow-y-auto thin-scroll px-4 sm:px-8 pt-[72px] sm:pt-[78px] pb-[104px]">
        {/* Compact Warm Ivory Glass Header Bar */}
        <div className="mx-auto w-full max-w-[980px] hud-glass rounded-2xl sm:rounded-full px-3.5 py-2 mb-5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Active Turn Player + Progress Counter */}
          <div className="flex items-center gap-2.5 min-w-0">
            {activeTurnPlayer && (
              <div className="flex items-center gap-2 pr-2.5 border-r border-[#DFCBB0]">
                <div
                  className="w-8 h-8 rounded-full overflow-hidden border-2 border-[#F59E0B] bg-[#FFF8EA] flex items-center justify-center shrink-0 shadow-xs"
                  title={`Vez de ${activeTurnPlayer.displayName}`}
                >
                  {activeMascotPortrait ? (
                    <img
                      src={activeMascotPortrait}
                      alt={activeTurnPlayer.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-base">{activeMascotMeta?.emoji || '🐱'}</span>
                  )}
                </div>
                <div className="leading-tight min-w-0">
                  <div className="font-display text-xs font-extrabold text-[#2B2118] truncate max-w-[125px]">
                    Vez de {activeTurnPlayer.displayName.split(' ')[0]}
                  </div>
                  <div className="text-[10px] font-semibold text-[#9A4A07] tabular-nums">
                    +10 pts por par
                    {streakCount >= 2 ? ` · ${streakCount}x combo!` : ''}
                  </div>
                </div>
              </div>
            )}

            <div className="text-xs font-semibold text-[#5C4B3B] flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-display font-extrabold text-[#2B2118]">
                {board.cardsMode === 'memory' ? 'Mesa da Memória' : 'Flashcards 3D'}
              </span>
              <span aria-hidden="true" className="text-[#C8AE8B]">
                ·
              </span>
              <span className="font-mono font-bold text-[#9A4A07] tabular-nums">
                {board.cardsMode === 'memory'
                  ? `${matchedSet.size}/${totalPairs} pares`
                  : `${totalPairs > 0 ? currentCardIdx + 1 : 0}/${totalPairs}`}
              </span>
            </div>
          </div>

          {/* Mode Toggle + Shuffle + Teacher Add Pair */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-full bg-[#EFE4D0] p-0.5 border border-[#DFCBB0]">
              <button
                type="button"
                onClick={() => handleModeSwitch('memory')}
                className={`px-3 py-1.5 text-xs font-display font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  board.cardsMode === 'memory'
                    ? 'bg-[#2B2118] text-[#FFFBF2] shadow-xs'
                    : 'text-[#6B5B4B] hover:text-[#2B2118]'
                }`}
              >
                Memória
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('flashcards')}
                className={`px-3 py-1.5 text-xs font-display font-bold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  board.cardsMode === 'flashcards'
                    ? 'bg-[#2B2118] text-[#FFFBF2] shadow-xs'
                    : 'text-[#6B5B4B] hover:text-[#2B2118]'
                }`}
              >
                Flashcards
              </button>
            </div>

            {board.cardsMode === 'memory' && (
              <button
                type="button"
                onClick={handleResetMemory}
                className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-display font-bold cursor-pointer whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#D97706]" />
                Embaralhar
              </button>
            )}

            {isTeacher && (
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="toy-btn-amber inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-display font-bold cursor-pointer whitespace-nowrap"
              >
                {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{showAddForm ? 'Fechar' : 'Novo par'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Teacher Add Pair Form (Warm Ivory Storybook Style) */}
        {isTeacher && showAddForm && (
          <form
            onSubmit={handleAddPair}
            className="mx-auto w-full max-w-[980px] mb-5 frosted-popover animate-dock-pop rounded-2xl p-4 grid grid-cols-1 md:grid-cols-5 gap-2.5"
          >
            <input
              type="text"
              placeholder="Palavra em inglês (ex: Cat)"
              value={newFront}
              onChange={(e) => setNewFront(e.target.value)}
              required
              className="rounded-xl border border-[#DFCBB0] bg-white px-3 py-2 text-sm text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
            <input
              type="text"
              placeholder="Par na carta (ex: Cat)"
              value={newMatch}
              onChange={(e) => setNewMatch(e.target.value)}
              className="rounded-xl border border-[#DFCBB0] bg-white px-3 py-2 text-sm text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
            <input
              type="text"
              placeholder="Tradução (ex: Gato)"
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              required
              className="rounded-xl border border-[#DFCBB0] bg-white px-3 py-2 text-sm text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
            <input
              type="text"
              placeholder="Frase simples (ex: The cat is happy!)"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              className="rounded-xl border border-[#DFCBB0] bg-white px-3 py-2 text-sm text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-[#D97706]"
            />
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newEmoji}
                onChange={(e) => setNewEmoji(e.target.value)}
                className="w-12 rounded-xl border border-[#DFCBB0] bg-white px-2 py-2 text-center text-sm"
                aria-label="Ícone"
              />
              <button
                type="submit"
                className="toy-btn-amber flex-1 rounded-xl px-3 py-2 text-xs font-display font-bold cursor-pointer"
              >
                Salvar
              </button>
            </div>
          </form>
        )}

        {/* MAIN TABLETOP BOARD CONTENT */}
        <div className="mx-auto w-full max-w-[940px] flex-1 flex flex-col justify-center">
          {board.cardsMode === 'memory' ? (
            <>
              {/* Celebratory Victory Banner when all pairs are matched */}
              {allMatched && (
                <div className="mb-5 frosted-popover animate-dock-pop rounded-2xl px-5 py-3.5 border-2 border-[#F59E0B]/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-b from-[#FBBF24] to-[#D97706] text-white flex items-center justify-center shadow-md shrink-0">
                      <Trophy className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-display text-base font-extrabold text-[#2B2118]">
                        Mesa completa! Todos os {totalPairs} pares encontrados!
                      </div>
                      <div className="text-xs text-[#6B5B4B]">
                        Clique em Jogar novamente para embaralhar uma nova rodada.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetMemory}
                    className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-display font-extrabold text-[#FFFDF7] cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Jogar novamente
                  </button>
                </div>
              )}

              {/* 3D Ceramic & Wood Memory Cards Grid */}
              <div
                key={`deal-${dealWaveKey}`}
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4"
              >
                {memoryCards.map((card, index) => {
                  const isMatched = matchedSet.has(card.pairId);
                  const isFlipped = flippedSet.has(card.id) || isMatched;
                  const isShaking = mismatchSet.has(card.id);
                  const isJustMatched = recentMatchPairId === card.pairId;
                  const showPointsPop = matchPointsPopId === card.id;

                  return (
                    <div
                      key={card.id}
                      style={{ animationDelay: `${index * 36}ms` }}
                      className={`relative animate-memory-deal ${
                        isShaking ? 'animate-memory-shake' : ''
                      } ${isJustMatched ? 'animate-memory-match z-20' : ''}`}
                    >
                      {/* Expanding Golden Halo Ring on Match */}
                      {isJustMatched && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-1.5 rounded-[22px] border-2 border-[#FBBF24] animate-memory-gold-ring"
                        />
                      )}

                      {/* Floating +10 pts Golden Reward Badge */}
                      {showPointsPop && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute left-1/2 -top-2 z-30 animate-points-rise rounded-full bg-gradient-to-b from-[#FBBF24] to-[#D97706] px-3 py-1 text-xs font-display font-extrabold text-[#FFFDF7] shadow-lg border border-[#FEF3C7] whitespace-nowrap flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>+10 pts</span>
                        </div>
                      )}

                      <div
                        role="button"
                        tabIndex={0}
                        aria-pressed={isFlipped}
                        aria-label={
                          isFlipped
                            ? `${card.front} — ${isMatched ? 'par encontrado' : 'carta virada'}`
                            : `Carta número ${index + 1}, clique para virar`
                        }
                        onClick={() => handleMemoryFlip(card)}
                        onKeyDown={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault();
                            handleMemoryFlip(card);
                          }
                        }}
                        className={`group perspective-1000 h-[142px] sm:h-[158px] w-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F59E0B]/55 rounded-2xl ${
                          !canInteract && !isFlipped
                            ? 'cursor-not-allowed opacity-85'
                            : isMatched
                              ? 'cursor-default'
                              : 'cursor-pointer'
                        }`}
                      >
                        <div
                          className={`memory-card-inner relative w-full h-full ${
                            isFlipped
                              ? 'rotate-y-180'
                              : 'group-hover:-translate-y-1.5 group-active:translate-y-0.5'
                          }`}
                        >
                          {/* BACK FACE (FACE DOWN — Handcrafted Carved Wood & Brass Medallion Tile) */}
                          <div className="backface-hidden absolute inset-0 rounded-2xl bg-gradient-to-b from-[#C76B1E] via-[#A95010] to-[#873B08] p-2.5 shadow-[0_6px_0_#592304,0_14px_24px_-8px_rgba(24,13,4,0.52)] border border-[#F6C88B]/55 flex flex-col items-center justify-between overflow-hidden">
                            {/* Subtle carved inner wooden border */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-1.5 rounded-[12px] border border-[#FDE68A]/30"
                            />
                            {/* Top shimmer highlight */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-4 top-0.5 h-2 rounded-full bg-white/15 blur-[2px]"
                            />

                            <div className="relative z-10 w-full flex items-center justify-between px-1">
                              <span className="font-mono text-[10px] font-bold text-[#FDE68A]/85 tabular-nums">
                                #{String(index + 1).padStart(2, '0')}
                              </span>
                              <span className="w-1.5 h-1.5 rounded-full bg-[#FDE68A]/55" />
                            </div>

                            {/* Center Brass Compass Medallion */}
                            <div className="relative z-10 w-12 h-12 rounded-full bg-gradient-to-b from-[#FEF3C7]/25 to-[#78350F]/40 border border-[#FDE68A]/55 flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform duration-200">
                              <Compass className="w-6 h-6 text-[#FEF3C7] drop-shadow-xs" />
                            </div>

                            <span className="relative z-10 font-display text-[11px] font-bold tracking-wide text-[#FEF3C7]/90">
                              LingoMesa
                            </span>
                          </div>

                          {/* FRONT FACE (FACE UP — Warm Ivory 3D Ceramic Tile: Image Card vs Simple Word Card) */}
                          <div
                            className={`backface-hidden rotate-y-180 absolute inset-0 rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between overflow-hidden border-2 transition-colors duration-200 ${
                              isMatched
                                ? 'bg-gradient-to-b from-[#FFFDF5] via-[#FEF7E0] to-[#ECFDF5] border-[#F59E0B] shadow-[0_6px_0_#B45309,0_14px_24px_-6px_rgba(180,83,9,0.4)]'
                                : isShaking
                                  ? 'bg-gradient-to-b from-[#FFFDF9] to-[#FFF1F2] border-[#E11D48] shadow-[0_6px_0_#BE123C,0_12px_20px_-6px_rgba(190,18,60,0.35)]'
                                  : card.side === 'prompt'
                                    ? 'bg-[#FFFBF2] border-[#E8C994] shadow-[0_6px_0_#C9AE89,0_14px_24px_-8px_rgba(32,18,6,0.42)]'
                                    : 'bg-gradient-to-b from-[#FFFDF9] to-[#F4EFE6] border-[#BBDAD6] shadow-[0_6px_0_#9ABBB7,0_14px_24px_-8px_rgba(32,18,6,0.42)]'
                            }`}
                          >
                            {/* Top Row: Clean Side Label (Imagem vs Palavra) + Audio Replay Button */}
                            <div className="relative z-10 flex items-center justify-between gap-1">
                              <span
                                className={`text-[10px] font-display font-extrabold tracking-wide ${
                                  isMatched
                                    ? 'text-[#059669]'
                                    : card.side === 'prompt'
                                      ? 'text-[#B45309]'
                                      : 'text-[#0F766E]'
                                }`}
                              >
                                {isMatched
                                  ? `${card.front} ✓`
                                  : card.side === 'prompt'
                                    ? 'Imagem'
                                    : 'Palavra'}
                              </span>

                              <div className="flex items-center gap-1">
                                {isMatched && (
                                  <span className="w-5 h-5 rounded-full bg-[#059669] text-white flex items-center justify-center shadow-xs">
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    speakEnglish(card.audioText || card.front, accent, 0.9);
                                  }}
                                  title="Ouvir pronúncia em inglês"
                                  aria-label={`Ouvir ${card.front}`}
                                  className="w-6 h-6 rounded-full bg-[#EFE4D0]/90 hover:bg-[#FDE68A] text-[#5C4B3B] hover:text-[#9A4A07] flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Volume2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Center Visual Content: Big 3D Illustration OR Big Kid-Friendly Word */}
                            {card.side === 'prompt' && card.imageUrl ? (
                              <div className="flex-1 flex items-center justify-center min-h-0 -my-1">
                                <img
                                  src={card.imageUrl}
                                  alt={card.front}
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  className="w-[100px] h-[100px] sm:w-[112px] sm:h-[112px] rounded-xl object-cover"
                                />
                              </div>
                            ) : card.side === 'match' ? (
                              <div className="my-auto text-center px-1">
                                <span className="font-display font-extrabold text-2xl sm:text-[28px] leading-none tracking-tight text-[#2B2118] block">
                                  {card.front}
                                </span>
                                {card.hint && (
                                  <span className="mt-1.5 text-[11px] font-semibold text-[#7A6855] block">
                                    {card.hint}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="my-auto text-center px-1">
                                <span
                                  className="text-4xl block mb-1 leading-none drop-shadow-xs"
                                  aria-hidden="true"
                                >
                                  {card.emoji}
                                </span>
                                <span className="font-display font-extrabold text-base leading-snug text-[#2B2118] line-clamp-2 block">
                                  {card.front}
                                </span>
                              </div>
                            )}

                            {/* Clean Bottom Spacer / Subtle Label */}
                            <div className="h-1" aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* 3D DIORAMA FLASHCARDS VIEW */
            <div className="flex flex-col items-center py-2">
              {activeFlashcard ? (
                <>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!canInteract) return;
                      playCardFlipSound();
                      const nextFlipped = !board.flashcardFlipped;
                      onUpdateBoard({ flashcardFlipped: nextFlipped });
                      speakEnglish(
                        nextFlipped
                          ? activeFlashcard.example || activeFlashcard.audioText
                          : activeFlashcard.audioText,
                        accent,
                        0.94
                      );
                    }}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        if (!canInteract) return;
                        playCardFlipSound();
                        onUpdateBoard({ flashcardFlipped: !board.flashcardFlipped });
                      }
                    }}
                    className="perspective-1000 w-full max-w-[560px] h-[310px] sm:h-[330px] cursor-pointer select-none"
                  >
                    <div
                      className={`memory-card-inner relative w-full h-full ${
                        board.flashcardFlipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      {/* Flashcard Front (Warm Ivory Ceramic: 3D Illustration + Simple English Word) */}
                      <div className="backface-hidden absolute inset-0 rounded-[28px] bg-[#FFFBF2] border-2 border-[#E5CFAF] shadow-[0_8px_0_#C9AE89,0_22px_40px_-10px_rgba(32,18,6,0.45)] p-6 sm:p-7 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#8C7256]">
                          <span>{activeFlashcard.category}</span>
                          <span>Clique para virar</span>
                        </div>
                        <div className="my-auto flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-7 text-center sm:text-left">
                          {activeFlashcard.imageUrl ? (
                            <img
                              src={activeFlashcard.imageUrl}
                              alt={activeFlashcard.front}
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl object-cover border border-[#E5D4B8]/80 shadow-xs shrink-0"
                            />
                          ) : (
                            <span className="text-6xl block shrink-0" aria-hidden="true">
                              {activeFlashcard.emoji}
                            </span>
                          )}
                          <div>
                            <h3 className="font-display text-4xl sm:text-5xl font-extrabold text-[#2B2118] tracking-tight leading-none">
                              {activeFlashcard.front}
                            </h3>
                            <p className="mt-2 text-xs sm:text-sm font-medium text-[#7A6855]">
                              Toque no cartão para ver a tradução e a frase!
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(activeFlashcard.audioText, accent, 0.9);
                            }}
                            className="toy-btn-cream inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-display font-bold cursor-pointer"
                          >
                            <Volume2 className="w-4 h-4 text-[#D97706]" />
                            Ouvir pronúncia ({accent === 'en-US' ? 'US' : 'UK'})
                          </button>
                        </div>
                      </div>

                      {/* Flashcard Back (Warm Handcrafted Amber-Wood: Translation + Kid-Friendly Sentence) */}
                      <div className="backface-hidden rotate-y-180 absolute inset-0 rounded-[28px] bg-gradient-to-b from-[#C76B1E] via-[#A95010] to-[#873B08] text-[#FFFBF2] border-2 border-[#F6C88B]/60 shadow-[0_8px_0_#592304,0_22px_40px_-10px_rgba(32,18,6,0.5)] p-6 sm:p-8 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#FDE68A]/90">
                          <span>{activeFlashcard.front} · Tradução & Frase</span>
                          <span>Clique para voltar</span>
                        </div>
                        <div className="text-center my-auto">
                          <h3 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight">
                            {activeFlashcard.back}
                          </h3>
                          {activeFlashcard.example && (
                            <p className="mt-4 text-lg sm:text-xl font-display font-semibold text-[#FEF3C7] max-w-md mx-auto leading-snug">
                              “{activeFlashcard.example}”
                            </p>
                          )}
                        </div>
                        <div className="flex items-center justify-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              speakEnglish(
                                activeFlashcard.example || activeFlashcard.audioText,
                                accent,
                                0.9
                              );
                            }}
                            className="inline-flex items-center gap-2 rounded-full bg-white/18 hover:bg-white/28 border border-[#FEF3C7]/35 px-4 py-2 text-xs font-display font-bold text-[#FFFDF7] cursor-pointer transition-colors"
                          >
                            <Volume2 className="w-4 h-4" />
                            Ouvir frase
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Tactile Flashcard Navigation Controls */}
                  <div className="mt-6 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playCardFlipSound();
                        onUpdateBoard({
                          activeCardIndex: (currentCardIdx - 1 + totalPairs) % totalPairs,
                          flashcardFlipped: false,
                        });
                      }}
                      className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs sm:text-sm font-display font-bold cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Anterior
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playCardFlipSound();
                        onUpdateBoard({ flashcardFlipped: !board.flashcardFlipped });
                      }}
                      className="tactile-roll-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs sm:text-sm font-display font-extrabold text-[#FFFDF7] cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      {board.flashcardFlipped ? 'Ocultar resposta' : 'Revelar resposta'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playCardFlipSound();
                        onUpdateBoard({
                          activeCardIndex: (currentCardIdx + 1) % totalPairs,
                          flashcardFlipped: false,
                        });
                      }}
                      className="toy-btn-cream inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs sm:text-sm font-display font-bold cursor-pointer"
                    >
                      Próxima
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {isTeacher && (
                    <button
                      type="button"
                      onClick={() => handleDeletePair(activeFlashcard.pairId)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#FFFBF2]/85 hover:bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remover este par do baralho
                    </button>
                  )}
                </>
              ) : (
                <div className="frosted-popover rounded-2xl p-10 text-center text-sm text-[#5C4B3B]">
                  Nenhuma carta cadastrada ainda. Use o botão “Novo par” para criar seu baralho.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
