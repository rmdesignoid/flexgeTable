import React, { useRef, useState } from 'react';
import {
  Eraser,
  Image as ImageIcon,
  Lock,
  MousePointer2,
  PenLine,
  StickyNote,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { BoardItemData } from '../../types';
import { generateId, NOTE_COLORS, STICKER_PRESETS } from '../../data/presets';
import { playStickerSound } from '../../lib/audio';

interface WhiteboardBoardProps {
  items: BoardItemData[];
  currentUserId: string;
  currentUserName: string;
  isTeacher: boolean;
  canInteract: boolean;
  onAddItem: (item: BoardItemData) => void;
  onUpdateItem: (itemId: string, updates: Partial<BoardItemData>) => void;
  onDeleteItem: (itemId: string) => void;
}

type ToolMode = 'select' | 'pen';

export const WhiteboardBoard: React.FC<WhiteboardBoardProps> = ({
  items,
  currentUserId,
  currentUserName,
  isTeacher,
  canInteract,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}) => {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<ToolMode>('select');
  const [penColor, setPenColor] = useState('#4F46E5');
  const [activeNoteColor, setActiveNoteColor] = useState(NOTE_COLORS[0].hex);
  const [showStickerBar, setShowStickerBar] = useState(false);
  const [showImageForm, setShowImageForm] = useState(false);
  const [imageUrl, setImageUrl] = useState('');

  // Smooth local drag override (only commits to Firestore on pointerUp)
  const [dragState, setDragState] = useState<{
    itemId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
  } | null>(null);

  // Active pen drawing state
  const [drawingPath, setDrawingPath] = useState<string>('');

  const handleAddNote = () => {
    if (!canInteract) return;
    const offset = (items.length % 5) * 28;
    onAddItem({
      itemId: generateId('note'),
      kind: 'note',
      x: 120 + offset,
      y: 100 + offset,
      width: 225,
      height: 170,
      content: 'Novo post-it...\nDigite vocabulário ou dica aqui.',
      pathData: '',
      color: activeNoteColor,
      rotation: (Math.random() - 0.5) * 4,
      locked: false,
      authorId: currentUserId,
      authorName: currentUserName,
    });
  };

  const handleAddText = () => {
    if (!canInteract) return;
    onAddItem({
      itemId: generateId('txt'),
      kind: 'text',
      x: 200 + (items.length % 4) * 24,
      y: 80 + (items.length % 4) * 24,
      width: 260,
      height: 60,
      content: 'Title or Topic',
      pathData: '',
      color: '#0F172A',
      rotation: 0,
      locked: false,
      authorId: currentUserId,
      authorName: currentUserName,
    });
  };

  const handleAddSticker = (emoji: string, color: string) => {
    if (!canInteract) return;
    playStickerSound();
    onAddItem({
      itemId: generateId('stk'),
      kind: 'sticker',
      x: 280 + (Math.random() - 0.5) * 180,
      y: 180 + (Math.random() - 0.5) * 120,
      width: 82,
      height: 82,
      content: emoji,
      pathData: '',
      color,
      rotation: (Math.random() - 0.5) * 16,
      locked: false,
      authorId: currentUserId,
      authorName: currentUserName,
    });
    setShowStickerBar(false);
  };

  const handleAddImage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canInteract || !imageUrl.trim().startsWith('http')) return;
    onAddItem({
      itemId: generateId('img'),
      kind: 'image',
      x: 180,
      y: 130,
      width: 280,
      height: 210,
      content: imageUrl.trim().slice(0, 500),
      pathData: '',
      color: '#FFFFFF',
      rotation: 0,
      locked: false,
      authorId: currentUserId,
      authorName: currentUserName,
    });
    setImageUrl('');
    setShowImageForm(false);
  };

  const startDrag = (e: React.PointerEvent, item: BoardItemData) => {
    if (tool !== 'select' || !canInteract || (item.locked && !isTeacher)) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'BUTTON') return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragState({
      itemId: item.itemId,
      startX: e.clientX,
      startY: e.clientY,
      origX: item.x,
      origY: item.y,
      curX: item.x,
      curY: item.y,
    });
  };

  const moveDrag = (e: React.PointerEvent) => {
    if (!dragState) return;
    const nx = dragState.origX + (e.clientX - dragState.startX);
    const ny = dragState.origY + (e.clientY - dragState.startY);
    setDragState({ ...dragState, curX: nx, curY: ny });
  };

  const endDrag = () => {
    if (!dragState) return;
    if (Math.hypot(dragState.curX - dragState.origX, dragState.curY - dragState.origY) > 3) {
      onUpdateItem(dragState.itemId, {
        x: Math.round(Math.max(-200, Math.min(2000, dragState.curX))),
        y: Math.round(Math.max(-100, Math.min(1400, dragState.curY))),
      });
    }
    setDragState(null);
  };

  // Freehand SVG pen drawing
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool !== 'pen' || !canInteract || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left + canvasRef.current.scrollLeft);
    const y = Math.round(e.clientY - rect.top + canvasRef.current.scrollTop);
    setDrawingPath(`M ${x} ${y}`);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool !== 'pen' || !drawingPath || !canvasRef.current) return;
    if (drawingPath.length > 5200) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.round(e.clientX - rect.left + canvasRef.current.scrollLeft);
    const y = Math.round(e.clientY - rect.top + canvasRef.current.scrollTop);
    setDrawingPath((prev) => `${prev} L ${x} ${y}`);
  };

  const handleCanvasPointerUp = () => {
    if (tool !== 'pen' || !drawingPath) return;
    if (drawingPath.includes('L ')) {
      onAddItem({
        itemId: generateId('str'),
        kind: 'stroke',
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        content: 'stroke',
        pathData: drawingPath.slice(0, 5800),
        color: penColor,
        rotation: 0,
        locked: false,
        authorId: currentUserId,
        authorName: currentUserName,
      });
    }
    setDrawingPath('');
  };

  const strokes = items.filter((i) => i.kind === 'stroke');
  const cards = items.filter((i) => i.kind !== 'stroke');

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden whiteboard-grid pt-[68px] pb-20">
      {/* Compact floating whiteboard tool bar */}
      <div className="z-10 mx-auto max-w-[94vw] rounded-2xl hud-glass flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 mb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTool('select')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
              tool === 'select'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            Mover
          </button>

          <button
            type="button"
            disabled={!canInteract}
            onClick={() => setTool('pen')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 ${
              tool === 'pen'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            Caneta
          </button>

          {tool === 'pen' && (
            <div className="flex items-center gap-1 px-1">
              {['#4F46E5', '#0F172A', '#E11D48', '#059669', '#D97706'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPenColor(c)}
                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                    penColor === c ? 'border-slate-900 scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label="Cor da caneta"
                />
              ))}
            </div>
          )}

          <div className="h-5 w-px bg-slate-200 mx-1" />

          <button
            type="button"
            disabled={!canInteract}
            onClick={handleAddNote}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-45"
          >
            <StickyNote className="w-3.5 h-3.5 text-amber-600" />
            Post-it
          </button>

          <div className="flex items-center gap-1">
            {NOTE_COLORS.slice(0, 4).map((nc) => (
              <button
                key={nc.hex}
                type="button"
                onClick={() => setActiveNoteColor(nc.hex)}
                className={`w-4 h-4 rounded-sm border cursor-pointer ${
                  activeNoteColor === nc.hex ? 'border-slate-900 scale-110' : 'border-slate-300'
                }`}
                style={{ backgroundColor: nc.hex }}
                title={`Cor: ${nc.name}`}
              />
            ))}
          </div>

          <button
            type="button"
            disabled={!canInteract}
            onClick={handleAddText}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-45"
          >
            <Type className="w-3.5 h-3.5 text-slate-600" />
            Texto
          </button>

          <button
            type="button"
            disabled={!canInteract}
            onClick={() => {
              setShowStickerBar((p) => !p);
              setShowImageForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-45"
          >
            Sticker
          </button>

          <button
            type="button"
            disabled={!canInteract}
            onClick={() => {
              setShowImageForm((p) => !p);
              setShowStickerBar(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-45"
          >
            <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
            Imagem
          </button>
        </div>

        {isTeacher && strokes.length > 0 && (
          <button
            type="button"
            onClick={() => strokes.forEach((s) => onDeleteItem(s.itemId))}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Limpar traços
          </button>
        )}
      </div>

      {/* Sticker picker bar */}
      {showStickerBar && (
        <div className="z-20 flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-4 py-2">
          {STICKER_PRESETS.map((stk) => (
            <button
              key={stk.id}
              type="button"
              onClick={() => handleAddSticker(stk.emoji, stk.color)}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-indigo-400 cursor-pointer"
            >
              <span className="text-base">{stk.emoji}</span>
              {stk.label}
            </button>
          ))}
        </div>
      )}

      {/* Image URL form */}
      {showImageForm && (
        <form
          onSubmit={handleAddImage}
          className="z-20 flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2"
        >
          <input
            type="url"
            placeholder="Cole uma URL https:// de imagem..."
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            required
            className="flex-1 max-w-md rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
          >
            Inserir
          </button>
        </form>
      )}

      {/* Interactive Canvas */}
      <div
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        className={`relative flex-1 overflow-auto ${tool === 'pen' ? 'cursor-crosshair touch-none' : 'cursor-default'}`}
      >
        <div className="relative min-w-[1100px] min-h-[700px]">
          {/* SVG Stroke Layer */}
          <svg className="pointer-events-none absolute inset-0 w-full h-full">
            {strokes.map((st) => (
              <path
                key={st.itemId}
                d={st.pathData}
                fill="none"
                stroke={st.color}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {drawingPath && (
              <path
                d={drawingPath}
                fill="none"
                stroke={penColor}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </svg>

          {/* Items Layer */}
          {cards.map((item) => {
            const isDragging = dragState?.itemId === item.itemId;
            const x = isDragging ? dragState.curX : item.x;
            const y = isDragging ? dragState.curY : item.y;
            const canEditThis = canInteract && (!item.locked || isTeacher);
            const canDeleteThis = isTeacher || (canInteract && !item.locked && item.authorId === currentUserId);

            return (
              <div
                key={item.itemId}
                onPointerDown={(e) => startDrag(e, item)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                style={{
                  transform: `translate(${x}px, ${y}px) rotate(${item.rotation}deg)`,
                  width: item.kind === 'sticker' ? item.width : item.width || 220,
                  minHeight: item.kind === 'sticker' ? item.height : undefined,
                  backgroundColor:
                    item.kind === 'note'
                      ? item.color
                      : item.kind === 'image'
                      ? '#FFFFFF'
                      : 'transparent',
                }}
                className={`group absolute top-0 left-0 select-none ${
                  tool === 'select' && canEditThis ? 'cursor-grab active:cursor-grabbing' : ''
                } ${
                  item.kind === 'note'
                    ? 'rounded-lg border border-black/10 p-3 shadow-md'
                    : item.kind === 'image'
                    ? 'rounded-xl border border-slate-200 p-2 shadow-sm'
                    : item.kind === 'text'
                    ? 'rounded-md px-2 py-1'
                    : 'flex items-center justify-center'
                }`}
              >
                {/* Floating action controls on hover */}
                {(isTeacher || canDeleteThis) && (
                  <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-3 -right-2 flex items-center gap-1 rounded-md bg-white border border-slate-200 px-1 py-0.5 shadow-sm z-10">
                    {isTeacher && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateItem(item.itemId, { locked: !item.locked });
                        }}
                        title={item.locked ? 'Destravar item' : 'Travar item'}
                        className="p-0.5 text-slate-500 hover:text-indigo-600 cursor-pointer"
                      >
                        {item.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                    )}
                    {canDeleteThis && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteItem(item.itemId);
                        }}
                        title="Excluir item"
                        className="p-0.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {item.kind === 'note' && (
                  <textarea
                    defaultValue={item.content}
                    disabled={!canEditThis}
                    onBlur={(e) => {
                      const val = e.target.value.slice(0, 1000);
                      if (val !== item.content) onUpdateItem(item.itemId, { content: val });
                    }}
                    rows={5}
                    className="w-full resize-none bg-transparent text-sm leading-relaxed text-slate-900 focus:outline-none placeholder:text-slate-500"
                  />
                )}

                {item.kind === 'text' && (
                  <input
                    type="text"
                    defaultValue={item.content}
                    disabled={!canEditThis}
                    onBlur={(e) => {
                      const val = e.target.value.slice(0, 200);
                      if (val !== item.content) onUpdateItem(item.itemId, { content: val });
                    }}
                    className="w-full bg-transparent font-display text-xl font-bold text-slate-900 focus:outline-none"
                  />
                )}

                {item.kind === 'sticker' && (
                  <span
                    className="text-6xl drop-shadow-sm"
                    role="img"
                    aria-label="Sticker"
                  >
                    {item.content}
                  </span>
                )}

                {item.kind === 'image' && (
                  <div className="overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={item.content}
                      alt="Recurso visual da aula"
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                )}

                {item.kind === 'note' && (
                  <p className="mt-1 text-[11px] text-slate-600/80 flex items-center justify-between">
                    <span className="truncate">{item.authorName}</span>
                    {item.locked && <Lock className="w-3 h-3 shrink-0" />}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
