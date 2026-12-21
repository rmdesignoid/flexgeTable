import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  StickyNote,
  Users,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { AvatarStyle, BoardItemData, ParticipantData, RoomData } from '../types';
import { AVATAR_COLORS, DECK_CARDS, NOTE_COLORS, STICKER_PRESETS } from '../data/presets';
import { speakEnglish, type TtsAccent } from '../lib/audio';
import {
  COLLECTIBLE_MASCOTS,
  getMascotMeta,
  resolveMascotId,
  type CollectibleMascotId,
  type ExtractedMascotAssets,
} from '../lib/mascotSprites';

export type ToolkitTab = 'players' | 'stickers' | 'extras';

interface ToolkitDrawerProps {
  open: boolean;
  activeTab: ToolkitTab;
  room: RoomData;
  participants: ParticipantData[];
  currentUserId: string;
  isTeacher: boolean;
  displayRemainingSec: number;
  accent: TtsAccent;
  quickNotes: BoardItemData[];
  sprites: Record<CollectibleMascotId, ExtractedMascotAssets | undefined>;
  onClose: () => void;
  onChangeTab: (tab: ToolkitTab) => void;
  onAwardPoints: (uid: string, delta: number, sticker?: string) => void;
  onTriggerSticker: (stickerId: string) => void;
  onSetTurn: (uid: string) => void;
  onMoveParticipantTile: (uid: string, delta: number) => void;
  onUpdateMyAvatar: (color: string, style: AvatarStyle) => void;
  onTimerControl: (action: 'start' | 'pause' | 'reset', presetSec?: number) => void;
  onDeckUpdate: (index: number, revealed: boolean) => void;
  onAddQuickNote: (text: string, color: string) => void;
}

export const ToolkitDrawer: React.FC<ToolkitDrawerProps> = ({
  open,
  activeTab,
  room,
  participants,
  currentUserId,
  isTeacher,
  displayRemainingSec,
  accent,
  quickNotes,
  sprites,
  onClose,
  onChangeTab,
  onAwardPoints,
  onTriggerSticker,
  onSetTurn,
  onMoveParticipantTile,
  onUpdateMyAvatar,
  onTimerControl,
  onDeckUpdate,
  onAddQuickNote,
}) => {
  const [noteText, setNoteText] = useState('');
  const [noteColor, setNoteColor] = useState(NOTE_COLORS[0].hex);

  if (!open) return null;

  const activeDeckCard = DECK_CARDS[room.deckCardIndex % DECK_CARDS.length];
  const activeTurnPlayer =
    participants.find((p) => p.uid === room.activeTurnUid) || participants[0];
  const mins = String(Math.floor(displayRemainingSec / 60)).padStart(2, '0');
  const secs = String(displayRemainingSec % 60).padStart(2, '0');

  const tabs: { id: ToolkitTab; label: string; icon: React.ReactNode }[] = [
    { id: 'players', label: 'Jogadores', icon: <Users className="w-4 h-4" /> },
    { id: 'stickers', label: 'Stickers', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'extras', label: 'Extras', icon: <Wand2 className="w-4 h-4" /> },
  ];

  return (
    <aside
      role="dialog"
      aria-label="Baú da aula"
      className="animate-popover-in fixed top-16 right-3 sm:right-4 z-30 w-[min(392px,calc(100vw-24px))] max-h-[calc(100vh-146px)] rounded-[28px] bg-[#FFFBF2]/96 backdrop-blur-md border-2 border-[#E5C996] shadow-[0_22px_50px_-14px_rgba(43,30,16,0.34)] flex flex-col overflow-hidden"
    >
      {/* Cozy Storybook Header */}
      <div className="px-5 pt-4 pb-3 bg-gradient-to-b from-[#FEF3C7]/80 to-[#FFFBF2] flex items-center justify-between gap-2 shrink-0">
        <h2 className="font-display text-lg font-extrabold text-[#2B2118]">
          Baú da Aventura
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar baú"
          className="w-9 h-9 rounded-full bg-[#FFFDF8] border border-[#E5D4B8] flex items-center justify-center text-[#6B5B4B] hover:bg-[#F7EFE0] hover:text-[#2B2118] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 3 Big, Clear, Kid-Friendly Tabs */}
      <div className="px-4 pb-3 border-b border-[#EBD9BA] shrink-0">
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#F3E7D2] p-1.5">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`min-h-[44px] rounded-xl px-2 py-2 flex items-center justify-center gap-1.5 text-xs sm:text-[13px] font-display font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FFFDF8] text-[#9A4A07] shadow-sm ring-1 ring-[#F59E0B]/40'
                    : 'text-[#6B5B4B] hover:text-[#2B2118]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div className="overflow-y-auto thin-scroll p-4 space-y-4">
        {/* TAB 1: JOGADORES & MASCOTES */}
        {activeTab === 'players' && (
          <div className="space-y-3">
            {participants.map((p) => {
              const isTurn = room.activeTurnUid === p.uid;
              const isMe = p.uid === currentUserId;
              const mId = resolveMascotId(p.avatarStyle);
              const mMeta = getMascotMeta(p.avatarStyle);
              const portraitUrl = sprites[mId]?.portraitUrl;

              return (
                <div
                  key={p.uid}
                  className={`rounded-2xl border-2 p-3 transition-colors ${
                    isTurn
                      ? 'border-[#F59E0B] bg-[#FFF7E2]'
                      : 'border-[#EBD9BA] bg-[#FFFDF8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-11 h-11 rounded-2xl overflow-hidden flex items-center justify-center text-lg shrink-0 bg-[#F7EBD5] border-2 border-white shadow-xs"
                        style={{ boxShadow: `0 0 0 1.5px ${isTurn ? '#F59E0B' : p.avatarColor}` }}
                      >
                        {portraitUrl ? (
                          <img
                            src={portraitUrl}
                            alt={mMeta.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          mMeta.emoji
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-[#2B2118] truncate">
                          {p.displayName}
                          {isMe && (
                            <span className="ml-1 text-[11px] font-medium text-[#8B7760]">
                              (você)
                            </span>
                          )}
                        </p>
                        <p className="text-xs font-medium text-[#7A6855]">
                          Casa {p.trailTileIndex === 0 ? 'GO' : p.trailTileIndex + 1}
                          {isTurn && (
                            <span className="ml-1.5 font-bold text-[#B45309]">· Na vez</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono text-base font-extrabold text-[#2B2118] tabular-nums">
                        {p.score} pts
                      </p>
                      <p className="text-xs font-bold text-[#B45309] tabular-nums">
                        {p.stickerCount} {p.lastSticker || '⭐'}
                      </p>
                    </div>
                  </div>

                  {isTeacher && (
                    <div className="mt-3 pt-2.5 border-t border-[#EBD9BA]/70 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAwardPoints(p.uid, 5)}
                          className="toy-btn-cream min-h-[38px] rounded-xl px-3 py-1 text-xs font-bold text-[#047857] cursor-pointer"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onAwardPoints(p.uid, 10, '⭐');
                            onTriggerSticker('star');
                          }}
                          className="toy-btn-green min-h-[38px] rounded-xl px-3 py-1 text-xs font-bold cursor-pointer"
                        >
                          +10 ⭐
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onMoveParticipantTile(p.uid, -1)}
                          title="Voltar 1 casa"
                          aria-label="Voltar 1 casa"
                          className="toy-btn-cream w-9 h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveParticipantTile(p.uid, 1)}
                          title="Avançar 1 casa"
                          aria-label="Avançar 1 casa"
                          className="toy-btn-cream w-9 h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        {!isTurn && (
                          <button
                            type="button"
                            onClick={() => onSetTurn(p.uid)}
                            className="toy-btn-amber min-h-[38px] rounded-xl px-3 py-1 text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            Vez
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Collectible Mascot Picker */}
            <div className="pt-3 border-t border-[#EBD9BA]">
              <p className="font-display text-xs font-bold text-[#5C4B3B] mb-2">
                Escolher meu mascote
              </p>
              <div className="grid grid-cols-2 gap-2 mb-3">
                {COLLECTIBLE_MASCOTS.map((m) => {
                  const me = participants.find((x) => x.uid === currentUserId);
                  const active = resolveMascotId(me?.avatarStyle) === m.id;
                  const portUrl = sprites[m.id]?.portraitUrl;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateMyAvatar(me?.avatarColor || m.accentHex, m.id)}
                      className={`min-h-[54px] rounded-2xl border-2 p-2 text-left flex items-center gap-2 transition-all cursor-pointer ${
                        active
                          ? 'border-[#D97706] bg-[#FFF7E2] text-[#78350F] shadow-xs'
                          : 'border-[#EBD9BA] bg-[#FFFDF8] text-[#5C4B3B] hover:bg-[#FAF2E4]'
                      }`}
                    >
                      <span className="w-10 h-10 rounded-xl overflow-hidden bg-[#F7EBD5] border border-white flex items-center justify-center shrink-0">
                        {portUrl ? (
                          <img
                            src={portUrl}
                            alt={m.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-lg">{m.emoji}</span>
                        )}
                      </span>
                      <span className="font-display text-xs font-bold truncate">
                        {m.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#85725F]">Cor:</span>
                {AVATAR_COLORS.map((c) => {
                  const me = participants.find((x) => x.uid === currentUserId);
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => onUpdateMyAvatar(c.hex, me?.avatarStyle || 'cat')}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        me?.avatarColor === c.hex ? 'border-[#2B2118] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: 6 BIG STICKERS WITH UNIQUE EFFECTS */}
        {activeTab === 'stickers' && (
          <div className="space-y-3">
            <p className="text-xs font-bold text-[#7A6855]">
              Premiar{' '}
              <span className="text-[#9A4A07]">
                {activeTurnPlayer?.displayName.split(' ')[0] || 'jogador'}
              </span>{' '}
              com efeito especial:
            </p>

            <div className="grid grid-cols-2 gap-3">
              {STICKER_PRESETS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    if (activeTurnPlayer && isTeacher) {
                      onAwardPoints(activeTurnPlayer.uid, 5, st.emoji);
                    }
                    onTriggerSticker(st.id);
                  }}
                  style={{ backgroundColor: st.color }}
                  className="min-h-[92px] rounded-2xl border-2 border-[#FFFDF8] shadow-[0_4px_0_rgba(148,108,58,0.28)] hover:-translate-y-0.5 active:translate-y-0.5 p-3 flex flex-col items-center justify-center gap-1.5 transition-transform cursor-pointer"
                >
                  <span className="text-4xl leading-none drop-shadow-xs">{st.emoji}</span>
                  <span className="font-display text-sm font-extrabold text-[#2B2118]">
                    {st.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: EXTRAS (SURPRISE CARD · QUICK NOTE · TIMER) */}
        {activeTab === 'extras' && (
          <div className="space-y-4">
            {/* Compact Surprise Deck Card */}
            <div className="rounded-2xl border-2 border-[#EBD9BA] bg-[#FFFDF8] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-extrabold text-[#9A4A07]">
                  🎴 Carta Surpresa ({(room.deckCardIndex % DECK_CARDS.length) + 1}/{DECK_CARDS.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onDeckUpdate(
                        (room.deckCardIndex - 1 + DECK_CARDS.length) % DECK_CARDS.length,
                        false
                      )
                    }
                    aria-label="Carta anterior"
                    className="w-8 h-8 rounded-xl bg-[#F5ECDC] hover:bg-[#EFE0C6] flex items-center justify-center text-[#5C4B3B] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeckUpdate((room.deckCardIndex + 1) % DECK_CARDS.length, false)}
                    aria-label="Próxima carta"
                    className="w-8 h-8 rounded-xl bg-[#F5ECDC] hover:bg-[#EFE0C6] flex items-center justify-center text-[#5C4B3B] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="font-display text-sm font-bold text-[#2B2118]">
                {activeDeckCard.title}
              </p>
              <p className="text-xs text-[#5C4B3B] leading-relaxed">
                {activeDeckCard.prompt}
              </p>

              {room.deckCardRevealed && (
                <div className="rounded-xl bg-[#FEF7DE] border border-[#F3D18E] p-2.5 text-xs font-medium text-[#7C410A]">
                  💡 {activeDeckCard.tip}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => speakEnglish(activeDeckCard.audioText, accent)}
                  className="toy-btn-cream flex-1 min-h-[40px] rounded-xl px-3 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#D97706]" />
                  Ouvir
                </button>
                <button
                  type="button"
                  onClick={() => onDeckUpdate(room.deckCardIndex, !room.deckCardRevealed)}
                  className="toy-btn-cream flex-1 min-h-[40px] rounded-xl px-3 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  {room.deckCardRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {room.deckCardRevealed ? 'Ocultar' : 'Dica'}
                </button>
              </div>
            </div>

            {/* Compact Timer Control */}
            <div className="rounded-2xl border-2 border-[#EBD9BA] bg-[#FFFDF8] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold text-[#5C4B3B]">
                  <Clock className="w-4 h-4 text-[#D97706]" />
                  Cronômetro
                </span>
                <span className="font-mono text-xl font-extrabold text-[#2B2118] tabular-nums">
                  {mins}:{secs}
                </span>
              </div>

              {isTeacher && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTimerControl(room.timerRunning ? 'pause' : 'start')}
                    className="toy-btn-amber flex-1 min-h-[40px] rounded-xl px-3 py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                  >
                    {room.timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {room.timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                  {[30, 60, 120].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onTimerControl('reset', sec)}
                      className="toy-btn-cream min-h-[40px] rounded-xl px-2.5 py-1.5 font-mono text-xs font-bold cursor-pointer"
                    >
                      {sec < 60 ? `${sec}s` : `${sec / 60}m`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onTimerControl('reset')}
                    aria-label="Zerar cronômetro"
                    className="toy-btn-cream w-10 h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Quick Note for Whiteboard */}
            <div className="rounded-2xl border-2 border-[#EBD9BA] bg-[#FFFDF8] p-3.5 space-y-2.5">
              <span className="inline-flex items-center gap-1.5 font-display text-xs font-extrabold text-[#5C4B3B]">
                <StickyNote className="w-4 h-4 text-[#D97706]" />
                Post-it rápido ({quickNotes.length})
              </span>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Nova palavra ou expressão..."
                className="w-full rounded-xl border border-[#E5D4B8] bg-[#FCF7EC] p-2.5 text-xs font-medium text-[#2B2118] focus:outline-none focus:border-[#D97706] resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {NOTE_COLORS.slice(0, 4).map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setNoteColor(c.hex)}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                        noteColor === c.hex ? 'border-[#2B2118] scale-110' : 'border-white'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      title={c.name}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!noteText.trim()}
                  onClick={() => {
                    onAddQuickNote(noteText.trim(), noteColor);
                    setNoteText('');
                  }}
                  className="toy-btn-amber min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  Salvar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
