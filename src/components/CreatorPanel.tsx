import React, { useState } from 'react';
import {
  AlignHorizontalSpaceAround,
  LayoutGrid,
  Move,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { BoardData, BoardType, CefrLevel, RoomData, TrailTileType } from '../types';
import {
  AIRPORT_HOTSPOTS,
  COFFEE_SHOP_HOTSPOTS,
  DEFAULT_CARD_ENTRIES,
  DEFAULT_TRAIL_TILES,
  generateId,
} from '../data/presets';

interface CreatorPanelProps {
  open: boolean;
  room: RoomData;
  boards: BoardData[];
  activeBoard: BoardData;
  selectedTileIdx?: number;
  onSelectTileIdx?: (idx: number) => void;
  onBalanceTilePositions?: () => void;
  onResetTilePositions?: () => void;
  onClose: () => void;
  onUpdateRoom: (updates: Partial<RoomData>) => void;
  onUpdateBoard: (boardId: string, updates: Partial<BoardData>) => void;
  onCreateBoard: (board: BoardData) => void;
  onDeleteBoard: (boardId: string) => void;
}

const BOARD_TYPE_LABELS: { type: BoardType; label: string; desc: string }[] = [
  { type: 'trail', label: 'Trilha 3D', desc: '18 casas + dado 3D' },
  { type: 'cards', label: 'Cartas / Memória', desc: 'Mesa 3D e flashcards' },
  { type: 'whiteboard', label: 'Quadro Livre', desc: 'Post-its e desenho' },
];

export const CreatorPanel: React.FC<CreatorPanelProps> = ({
  open,
  room,
  boards,
  activeBoard,
  selectedTileIdx: controlledTileIdx,
  onSelectTileIdx,
  onBalanceTilePositions,
  onResetTilePositions,
  onClose,
  onUpdateRoom,
  onUpdateBoard,
  onCreateBoard,
  onDeleteBoard,
}) => {
  const [localTileIdx, setLocalTileIdx] = useState(0);
  const [newBoardTitle, setNewBoardTitle] = useState('');

  if (!open) return null;

  const rawTileIdx = controlledTileIdx ?? localTileIdx;
  const selectedTileIdx = Math.max(
    0,
    Math.min(Math.max(0, activeBoard.tiles.length - 1), rawTileIdx)
  );
  const setSelectedTileIdx = (idx: number) => {
    setLocalTileIdx(idx);
    onSelectTileIdx?.(idx);
  };

  const handleAddBoard = (type: BoardType) => {
    const order = boards.length;
    const baseTitle = newBoardTitle.trim() || BOARD_TYPE_LABELS.find((b) => b.type === type)?.label || 'Novo Board';
    const board: BoardData = {
      boardId: generateId('brd'),
      order,
      title: baseTitle.slice(0, 80),
      subtitle:
        type === 'trail'
          ? 'Trilha personalizada em 3D'
          : type === 'roleplay'
          ? 'Cenário isométrico de diálogo'
          : type === 'cards'
          ? 'Pares e flashcards de revisão'
          : 'Anotações, mapas mentais e stickers',
      type,
      theme: type === 'roleplay' ? 'airport' : 'meadow',
      cardsMode: 'memory',
      tiles: type === 'trail' ? DEFAULT_TRAIL_TILES.map((t) => ({ ...t })) : [],
      hotspots: type === 'roleplay' ? AIRPORT_HOTSPOTS.map((h) => ({ ...h })) : [],
      cards: type === 'cards' ? DEFAULT_CARD_ENTRIES.map((c) => ({ ...c })) : [],
      matchedPairIds: [],
      flippedCardIds: [],
      activeCardIndex: 0,
      flashcardFlipped: false,
      ...(type === 'trail' ? { selectedMapId: 'coastal-village' as const, placedProps: [] } : {}),
    };
    onCreateBoard(board);
    setNewBoardTitle('');
  };

  const tile = activeBoard.tiles[selectedTileIdx] || activeBoard.tiles[0];

  return (
    <aside className="fixed top-16 right-3 sm:right-4 bottom-[84px] w-[min(392px,calc(100vw-24px))] flex flex-col rounded-[28px] bg-[#FFFBF2]/96 backdrop-blur-md border-2 border-[#E5C996] shadow-[0_22px_50px_-14px_rgba(43,30,16,0.34)] animate-popover-in z-30 overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#EBD9BA] bg-gradient-to-b from-[#FEF3C7]/80 to-[#FFFBF2] px-5 py-3.5 shrink-0">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[#D97706]" />
          <h3 className="font-display text-base font-extrabold text-[#2B2118]">
            Modo Criação (Professor)
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-[#FFFDF8] border border-[#E5D4B8] flex items-center justify-center text-[#6B5B4B] hover:bg-[#F7EFE0] hover:text-[#2B2118] cursor-pointer"
          aria-label="Fechar editor"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-5">
        {/* Room metadata */}
        <section className="space-y-2.5">
          <h4 className="font-display text-xs font-bold text-[#7A6855]">Configurações da Aula</h4>
          <input
            type="text"
            defaultValue={room.title}
            key={room.title}
            onBlur={(e) => {
              const v = e.target.value.trim().slice(0, 100);
              if (v && v !== room.title) onUpdateRoom({ title: v });
            }}
            className="w-full rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] px-3 py-2 text-sm font-semibold text-[#2B2118] focus:outline-none focus:border-[#D97706]"
            aria-label="Título da aula"
          />
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-[#6B5B4B]">Nível CEFR:</label>
            <select
              value={room.level}
              onChange={(e) => onUpdateRoom({ level: e.target.value as CefrLevel })}
              className="rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] px-2.5 py-1.5 text-xs font-bold text-[#2B2118]"
            >
              {(['A1', 'A2', 'B1', 'B2', 'C1'] as CefrLevel[]).map((lv) => (
                <option key={lv} value={lv}>
                  {lv}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Active Board Editor */}
        <section className="space-y-3 pt-4 border-t border-[#EBD9BA]">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-xs font-bold text-[#7A6855]">Board Ativo</h4>
            {boards.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteBoard(activeBoard.boardId)}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir board
              </button>
            )}
          </div>
          <input
            type="text"
            defaultValue={activeBoard.title}
            key={`bt-${activeBoard.boardId}-${activeBoard.title}`}
            onBlur={(e) => {
              const v = e.target.value.trim().slice(0, 80);
              if (v && v !== activeBoard.title) {
                onUpdateBoard(activeBoard.boardId, { title: v });
              }
            }}
            className="w-full rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] px-3 py-2 text-sm font-medium text-[#2B2118] focus:outline-none focus:border-[#D97706]"
          />

          {/* Trail tile positioning & editor */}
          {activeBoard.type === 'trail' && tile && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#FFF6E5] border border-[#F0CFA0] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[#7C470A]">
                  <Move className="w-3.5 h-3.5 shrink-0 text-[#D97706]" />
                  <span className="font-display text-xs font-bold">
                    Posição das Casas no Mapa
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#6B5340]">
                  Arraste qualquer casa direto no mapa para personalizar o trajeto. Ao equilibrar, o espaçamento horizontal fica uniforme mantendo a altura vertical (Y) de cada casa.
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onBalanceTilePositions?.()}
                    title="Distribui igualmente o espaço horizontal mantendo a posição vertical de cada casa"
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] px-2.5 py-2 text-[11px] font-bold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <AlignHorizontalSpaceAround className="w-3.5 h-3.5 shrink-0" />
                    <span>Equilibrar espaçamentos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onResetTilePositions?.()}
                    title="Restaura todas as casas para o caminho padrão da ilha"
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DFC7A2] bg-[#FFFDF8] hover:bg-[#F7EFE0] px-2.5 py-2 text-[11px] font-bold text-[#5C4B3B] transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Restaurar</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 rounded-2xl bg-[#FAF2E3] border border-[#EBD9BA] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-[#5C4B3B]">Editar casa</span>
                  <select
                    value={selectedTileIdx}
                    onChange={(e) => setSelectedTileIdx(Number(e.target.value))}
                    className="rounded-lg border border-[#E5D4B8] bg-[#FFFDF8] px-2 py-1 text-xs font-semibold text-[#2B2118]"
                  >
                    {activeBoard.tiles.map((t, i) => (
                      <option key={t.id} value={i}>
                        Casa {i + 1} · {t.label}
                      </option>
                    ))}
                  </select>
                </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  key={`tl-${tile.id}-${tile.label}`}
                  defaultValue={tile.label}
                  onBlur={(e) => {
                    const updated = [...activeBoard.tiles];
                    updated[selectedTileIdx] = { ...tile, label: e.target.value.slice(0, 10) || 'Q' };
                    onUpdateBoard(activeBoard.boardId, { tiles: updated });
                  }}
                  placeholder="Rótulo"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <select
                  value={tile.type}
                  onChange={(e) => {
                    const updated = [...activeBoard.tiles];
                    updated[selectedTileIdx] = { ...tile, type: e.target.value as TrailTileType };
                    onUpdateBoard(activeBoard.boardId, { tiles: updated });
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="speaking">Speaking</option>
                  <option value="grammar">Grammar</option>
                  <option value="pronunciation">Pronunciation</option>
                  <option value="surprise">Carta Surpresa</option>
                  <option value="bonus">Bônus</option>
                  <option value="advance">Avance</option>
                  <option value="back">Volte</option>
                </select>
              </div>

              <textarea
                key={`tp-${tile.id}`}
                defaultValue={tile.prompt}
                onBlur={(e) => {
                  const updated = [...activeBoard.tiles];
                  updated[selectedTileIdx] = {
                    ...tile,
                    prompt: e.target.value.slice(0, 400),
                    audioText: e.target.value.slice(0, 240),
                  };
                  onUpdateBoard(activeBoard.boardId, { tiles: updated });
                }}
                rows={3}
                placeholder="Desafio em inglês..."
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />

              <select
                value={tile.challengeMode || 'written'}
                onChange={(e) => {
                  const updated = [...activeBoard.tiles];
                  updated[selectedTileIdx] = {
                    ...tile,
                    challengeMode: e.target.value as 'mcq' | 'sentence' | 'written',
                  };
                  onUpdateBoard(activeBoard.boardId, { tiles: updated });
                }}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium"
              >
                <option value="written">Modo: Resposta escrita + Dica progressiva</option>
                <option value="mcq">Modo: Múltipla escolha interativa</option>
                <option value="sentence">Modo: Montar frase (Word Builder)</option>
              </select>

              {tile.challengeMode === 'mcq' && (
                <div className="space-y-1.5 pt-1">
                  {[0, 1, 2, 3].map((optIdx) => (
                    <div key={optIdx} className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name={`correct-${tile.id}`}
                        checked={(tile.correctOptionIndex ?? 0) === optIdx}
                        onChange={() => {
                          const updated = [...activeBoard.tiles];
                          updated[selectedTileIdx] = { ...tile, correctOptionIndex: optIdx };
                          onUpdateBoard(activeBoard.boardId, { tiles: updated });
                        }}
                        title="Marcar como correta"
                      />
                      <input
                        type="text"
                        key={`opt-${tile.id}-${optIdx}`}
                        defaultValue={tile.options?.[optIdx] || ''}
                        onBlur={(e) => {
                          const nextOpts = [...(tile.options || ['', '', '', ''])];
                          nextOpts[optIdx] = e.target.value.slice(0, 120);
                          const updated = [...activeBoard.tiles];
                          updated[selectedTileIdx] = {
                            ...tile,
                            options: nextOpts.filter((x, i) => i < 2 || x.trim().length > 0),
                          };
                          onUpdateBoard(activeBoard.boardId, { tiles: updated });
                        }}
                        placeholder={`Alternativa ${String.fromCharCode(65 + optIdx)}`}
                        className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

              {tile.challengeMode === 'sentence' && (
                <input
                  type="text"
                  key={`sent-${tile.id}`}
                  defaultValue={tile.expectedSentence || ''}
                  onBlur={(e) => {
                    const sentence = e.target.value.trim().slice(0, 160);
                    const words = sentence
                      .split(/\s+/)
                      .filter(Boolean)
                      .sort((a, b) => a.localeCompare(b));
                    const updated = [...activeBoard.tiles];
                    updated[selectedTileIdx] = {
                      ...tile,
                      expectedSentence: sentence,
                      wordBank: words,
                    };
                    onUpdateBoard(activeBoard.boardId, { tiles: updated });
                  }}
                  placeholder="Frase correta (embaralhada automaticamente)"
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              )}

              <input
                type="text"
                key={`th-${tile.id}`}
                defaultValue={tile.hint}
                onBlur={(e) => {
                  const updated = [...activeBoard.tiles];
                  updated[selectedTileIdx] = { ...tile, hint: e.target.value.slice(0, 200) };
                  onUpdateBoard(activeBoard.boardId, { tiles: updated });
                }}
                placeholder="Dica oculta"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />

              <input
                type="url"
                key={`ti-${tile.id}`}
                defaultValue={tile.imageUrl || ''}
                onBlur={(e) => {
                  const url = e.target.value.trim();
                  if (url && !url.startsWith('http')) return;
                  const updated = [...activeBoard.tiles];
                  updated[selectedTileIdx] = { ...tile, imageUrl: url };
                  onUpdateBoard(activeBoard.boardId, { tiles: updated });
                }}
                placeholder="URL da imagem opcional (https://...)"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              </div>
            </div>
          )}

          {/* Roleplay theme switcher */}
          {activeBoard.type === 'roleplay' && (
            <div className="rounded-2xl bg-[#FAF2E3] border border-[#EBD9BA] p-3 space-y-2">
              <p className="font-display text-xs font-bold text-[#5C4B3B]">Cenário ilustrado</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoard(activeBoard.boardId, {
                      theme: 'coffeeshop',
                      hotspots: COFFEE_SHOP_HOTSPOTS,
                      subtitle: 'Coffee Shop · Cenário isométrico de diálogo',
                    })
                  }
                  className={`rounded-xl border-2 px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    activeBoard.theme !== 'airport'
                      ? 'border-[#D97706] bg-[#FFF7E2] text-[#9A4A07]'
                      : 'border-[#EBD9BA] bg-[#FFFDF8] text-[#5C4B3B]'
                  }`}
                >
                  Coffee Shop
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBoard(activeBoard.boardId, {
                      theme: 'airport',
                      hotspots: AIRPORT_HOTSPOTS,
                      subtitle: 'Airport Gate · Check-in, segurança e embarque',
                    })
                  }
                  className={`rounded-xl border-2 px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    activeBoard.theme === 'airport'
                      ? 'border-[#D97706] bg-[#FFF7E2] text-[#9A4A07]'
                      : 'border-[#EBD9BA] bg-[#FFFDF8] text-[#5C4B3B]'
                  }`}
                >
                  Airport Gate
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Add new board to workspace */}
        <section className="space-y-2.5 pt-4 border-t border-[#EBD9BA]">
          <h4 className="font-display text-xs font-bold text-[#7A6855]">Adicionar Novo Board à Aula</h4>
          <input
            type="text"
            placeholder="Nome do board (ex: Revisão Final)"
            value={newBoardTitle}
            onChange={(e) => setNewBoardTitle(e.target.value)}
            className="w-full rounded-xl border border-[#E5D4B8] bg-[#FFFDF8] px-3 py-2 text-sm text-[#2B2118] focus:outline-none focus:border-[#D97706]"
          />
          <div className="grid grid-cols-2 gap-2">
            {BOARD_TYPE_LABELS.map((bt) => (
              <button
                key={bt.type}
                type="button"
                onClick={() => handleAddBoard(bt.type)}
                className="flex flex-col items-start rounded-2xl border-2 border-[#EBD9BA] bg-[#FFFDF8] p-2.5 text-left hover:border-[#F59E0B] hover:bg-[#FFF7E2] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1 font-display text-xs font-bold text-[#2B2118]">
                  <Plus className="w-3.5 h-3.5 text-[#D97706]" />
                  {bt.label}
                </span>
                <span className="text-[11px] text-[#7A6855] mt-0.5">{bt.desc}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
};
