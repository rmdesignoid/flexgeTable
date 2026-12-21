import React, { useEffect, useRef, useState } from 'react';
import { FlipHorizontal2, Tag, Trash2, Volume2, X } from 'lucide-react';
import type { PlacedProp, PropTypeId } from '../../types';
import { getPropMeta } from '../../lib/propSprites';
import { speakEnglish, type TtsAccent } from '../../lib/audio';

interface BoardPropsLayerProps {
  propsList: PlacedProp[];
  propSprites: Partial<Record<PropTypeId, string>>;
  isEditMode: boolean;
  selectedPropId: string | null;
  accent: TtsAccent;
  onSelectProp: (propId: string | null) => void;
  onUpdateProp: (propId: string, updates: Partial<PlacedProp>) => void;
  onDeleteProp: (propId: string) => void;
}

const SCALE_PRESETS = [
  { label: 'P', value: 0.78, title: 'Pequeno (0.78x)' },
  { label: 'M', value: 1.0, title: 'Médio (1.0x)' },
  { label: 'G', value: 1.3, title: 'Grande (1.3x)' },
];

/**
 * Interactive 2.5D Diorama Props Layer with shared Y-Sorting (`zIndex: 100 + Math.round(y * 10)`).
 * - Edit Mode: Drag freely in stage percentages, adjust scale (P/M/G + slider), flip horizontally,
 *   attach an optional quick English vocabulary label, or delete.
 * - Play Mode: Locked (`pointer-events-none`) unless a quick vocabulary label is attached,
 *   allowing students to hover/click labeled props to read & hear the English phrase.
 */
export const BoardPropsLayer: React.FC<BoardPropsLayerProps> = ({
  propsList,
  propSprites,
  isEditMode,
  selectedPropId,
  accent,
  onSelectProp,
  onUpdateProp,
  onDeleteProp,
}) => {
  const [dragPreview, setDragPreview] = useState<{ id: string; x: number; y: number } | null>(null);
  const [editingLabelPropId, setEditingLabelPropId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [activeVocabId, setActiveVocabId] = useState<string | null>(null);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    propId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    offsetX: number;
    offsetY: number;
    planeRect: DOMRect | null;
    latestX: number;
    latestY: number;
  }>({
    active: false,
    moved: false,
    propId: '',
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    offsetX: 0,
    offsetY: 0,
    planeRect: null,
    latestX: 50,
    latestY: 50,
  });

  // Close inline label editor when prop selection changes or leaving Edit Mode
  useEffect(() => {
    if (!isEditMode || editingLabelPropId !== selectedPropId) {
      setEditingLabelPropId(null);
    }
  }, [isEditMode, selectedPropId, editingLabelPropId]);

  // Deselect prop when clicking outside props/toolbar during Edit Mode
  useEffect(() => {
    if (!isEditMode || !selectedPropId) return;
    const onGlobalPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-placed-prop="true"]') || target.closest('[data-prop-toolbar="true"]')) {
        return;
      }
      onSelectProp(null);
    };
    window.addEventListener('pointerdown', onGlobalPointerDown);
    return () => window.removeEventListener('pointerdown', onGlobalPointerDown);
  }, [isEditMode, selectedPropId, onSelectProp]);

  const handlePropPointerDown = (e: React.PointerEvent<HTMLDivElement>, prop: PlacedProp) => {
    if (!isEditMode) return;
    if ((e.target as HTMLElement).closest('[data-prop-toolbar="true"]')) return;
    e.stopPropagation();

    const planeEl = e.currentTarget.closest('[data-stage-plane="true"]') as HTMLElement | null;
    const rect = planeEl ? planeEl.getBoundingClientRect() : null;
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const pointerXPct = ((e.clientX - rect.left) / rect.width) * 100;
    const pointerYPct = ((e.clientY - rect.top) / rect.height) * 100;

    onSelectProp(prop.id);
    dragRef.current = {
      active: true,
      moved: false,
      propId: prop.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: prop.x - pointerXPct,
      offsetY: prop.y - pointerYPct,
      planeRect: rect,
      latestX: prop.x,
      latestY: prop.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!isEditMode || !state.active || state.pointerId !== e.pointerId || !state.planeRect) {
      return;
    }
    e.stopPropagation();

    const dist = Math.hypot(e.clientX - state.startClientX, e.clientY - state.startClientY);
    if (!state.moved && dist < 3) return;
    state.moved = true;

    const rawX = ((e.clientX - state.planeRect.left) / state.planeRect.width) * 100 + state.offsetX;
    const rawY = ((e.clientY - state.planeRect.top) / state.planeRect.height) * 100 + state.offsetY;
    const clampedX = Math.max(4, Math.min(96, Number(rawX.toFixed(2))));
    const clampedY = Math.max(16, Math.min(92, Number(rawY.toFixed(2))));

    state.latestX = clampedX;
    state.latestY = clampedY;
    setDragPreview({ id: state.propId, x: clampedX, y: clampedY });
  };

  const handlePropPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!isEditMode || !state.active || state.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const { moved, propId, latestX, latestY } = state;
    state.active = false;
    state.planeRect = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    setDragPreview(null);
    if (moved) {
      onUpdateProp(propId, { x: latestX, y: latestY });
    }
  };

  const commitLabel = (propId: string) => {
    const cleaned = labelDraft.trim().slice(0, 40);
    onUpdateProp(propId, { label: cleaned });
    setEditingLabelPropId(null);
  };

  if (propsList.length === 0) return null;

  return (
    <>
      {propsList.map((prop) => {
        const meta = getPropMeta(prop.propType);
        const spriteUrl = propSprites[prop.propType];
        const isSelected = isEditMode && selectedPropId === prop.id;
        const isDraggingThis = isEditMode && dragPreview?.id === prop.id;
        const posX = isDraggingThis && dragPreview ? dragPreview.x : prop.x;
        const posY = isDraggingThis && dragPreview ? dragPreview.y : prop.y;
        const safeScale = Math.max(0.7, Math.min(1.4, prop.scale || 1));
        const widthPct = Number((meta.defaultWidthPct * safeScale).toFixed(2));
        const hasLabel = Boolean(prop.label && prop.label.trim().length > 0);
        const isVocabOpen = !isEditMode && hasLabel && activeVocabId === prop.id;

        // Shared 2.5D Y-Sorting with StorybookMascot (100 + Math.round(y * 10))
        const ySortedZ = 100 + Math.round(posY * 10);

        return (
          <div
            key={prop.id}
            data-placed-prop="true"
            data-no-stage-drag={isEditMode || hasLabel ? 'true' : undefined}
            onPointerDown={(e) => handlePropPointerDown(e, prop)}
            onPointerMove={handlePropPointerMove}
            onPointerUp={handlePropPointerEnd}
            onPointerCancel={handlePropPointerEnd}
            onMouseEnter={() => {
              if (!isEditMode && hasLabel) setActiveVocabId(prop.id);
            }}
            onMouseLeave={() => {
              if (!isEditMode && activeVocabId === prop.id) setActiveVocabId(null);
            }}
            onClick={(e) => {
              if (!isEditMode && hasLabel && prop.label) {
                e.stopPropagation();
                setActiveVocabId(prop.id);
                speakEnglish(prop.label, accent, 0.94);
              }
            }}
            style={{
              left: `${posX}%`,
              top: `${posY}%`,
              width: `${widthPct}%`,
              minWidth: `${Math.round(46 * safeScale)}px`,
              maxWidth: `${Math.round(138 * safeScale)}px`,
              zIndex: isSelected || isDraggingThis ? 1800 : ySortedZ,
              transformOrigin: 'bottom center',
            }}
            className={`animate-prop-pop absolute -translate-x-1/2 -translate-y-[94%] select-none ${
              isEditMode
                ? isDraggingThis
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : hasLabel
                  ? 'cursor-pointer'
                  : 'pointer-events-none'
            }`}
          >
            {/* Soft Ground Contact Shadow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 bottom-[2%] -translate-x-1/2 w-[74%] h-[16%] rounded-full bg-[#1C140D]/35 blur-[4px]"
            />

            {/* Edit Mode Selection Halo */}
            {isSelected && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-1.5 rounded-2xl border-2 border-dashed border-[#F59E0B] bg-[#FEF3C7]/15 shadow-[0_0_0_2px_rgba(255,251,242,0.7)]"
              />
            )}

            {/* 3D Toy Diorama Prop Sprite */}
            <div
              className="relative w-full flex items-end justify-center"
              style={{
                transform: prop.flipX ? 'scaleX(-1)' : 'scaleX(1)',
                transformOrigin: 'bottom center',
              }}
            >
              {spriteUrl ? (
                <img
                  src={spriteUrl}
                  alt={prop.label ? `${meta.name}: ${prop.label}` : meta.name}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className={`w-full h-auto object-contain drop-shadow-[0_6px_8px_rgba(32,21,10,0.30)] transition-transform duration-150 ${
                    isDraggingThis ? 'scale-[1.05]' : ''
                  }`}
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-[#FFF8EA]/90 border-2 border-[#E5C996] flex items-center justify-center text-2xl shadow-md">
                  {meta.emoji}
                </div>
              )}
            </div>

            {/* Subtle Vocabulary Indicator Badge (Play Mode & Edit Mode when labeled) */}
            {hasLabel && !isSelected && (
              <div
                className={`pointer-events-none absolute left-1/2 -top-2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-display font-bold shadow-md border transition-all duration-150 flex items-center gap-1 ${
                  isVocabOpen || isEditMode
                    ? 'opacity-100 scale-100 bg-[#2B2118]/92 text-[#FFFBF2] border-[#F59E0B]/70'
                    : 'opacity-85 scale-95 bg-[#FFFBF2]/92 text-[#3D2E20] border-[#E5D4B8]'
                }`}
              >
                <Volume2 className="w-3 h-3 text-[#F59E0B] shrink-0" />
                <span>{prop.label}</span>
              </div>
            )}

            {/* Floating Mini Control Toolbar Above Selected Prop in Edit Mode */}
            {isSelected && (
              <div
                data-prop-toolbar="true"
                data-no-stage-drag="true"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="frosted-popover animate-dock-pop absolute left-1/2 -top-3 -translate-x-1/2 -translate-y-full rounded-2xl px-2 py-1.5 flex flex-col gap-1.5 z-[2500] shadow-xl min-w-[218px]"
              >
                <div className="flex items-center gap-1">
                  {/* P / M / G Quick Scale Buttons */}
                  <div className="flex items-center rounded-xl bg-[#F3E9D8] p-0.5 shrink-0">
                    {SCALE_PRESETS.map((preset) => {
                      const active = Math.abs(safeScale - preset.value) < 0.08;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          title={preset.title}
                          onClick={() => onUpdateProp(prop.id, { scale: preset.value })}
                          className={`w-6 h-6 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#D97706] text-white shadow-xs'
                              : 'text-[#5C4B3B] hover:text-[#2B2118]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Compact Scale Slider (0.7x - 1.4x) */}
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={safeScale}
                    onChange={(e) =>
                      onUpdateProp(prop.id, { scale: Number(e.target.value) })
                    }
                    aria-label="Tamanho do elemento"
                    title={`Escala ${safeScale.toFixed(2)}x`}
                    className="w-14 accent-[#D97706] cursor-pointer"
                  />

                  <div className="w-px h-4 bg-[#DFCBB0] mx-0.5 shrink-0" />

                  {/* Horizontal Flip */}
                  <button
                    type="button"
                    onClick={() => onUpdateProp(prop.id, { flipX: !prop.flipX })}
                    title="Espelhar horizontalmente"
                    aria-label="Espelhar horizontalmente"
                    className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      prop.flipX
                        ? 'bg-[#FFF3D6] text-[#9A4A07] ring-1 ring-[#F59E0B]/40'
                        : 'text-[#5C4B3B] hover:bg-white/80 hover:text-[#2B2118]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Quick Vocabulary Label Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      if (editingLabelPropId === prop.id) {
                        setEditingLabelPropId(null);
                      } else {
                        setLabelDraft(prop.label || '');
                        setEditingLabelPropId(prop.id);
                      }
                    }}
                    title="Adicionar rótulo / palavra-chave em inglês"
                    aria-label="Rótulo rápido em inglês"
                    className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      hasLabel || editingLabelPropId === prop.id
                        ? 'bg-[#FFF3D6] text-[#9A4A07] ring-1 ring-[#F59E0B]/40'
                        : 'text-[#5C4B3B] hover:bg-white/80 hover:text-[#2B2118]'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                  </button>

                  {/* Delete Prop */}
                  <button
                    type="button"
                    onClick={() => onDeleteProp(prop.id)}
                    title="Excluir elemento"
                    aria-label="Excluir elemento"
                    className="w-7 h-7 rounded-xl flex items-center justify-center text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Inline Quick Vocabulary Note Editor */}
                {editingLabelPropId === prop.id && (
                  <div className="flex items-center gap-1 pt-1 border-t border-[#E5D6BE]/80">
                    <input
                      type="text"
                      autoFocus
                      maxLength={40}
                      value={labelDraft}
                      onChange={(e) => setLabelDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitLabel(prop.id);
                        } else if (e.key === 'Escape') {
                          setEditingLabelPropId(null);
                        }
                      }}
                      onBlur={() => commitLabel(prop.id)}
                      placeholder={`Ex: ${meta.labelPlaceholder}`}
                      className="flex-1 min-w-0 rounded-lg border border-[#E5D4B8] bg-white px-2 py-1 text-[11px] font-medium text-[#2B2118] focus:outline-none focus:border-[#D97706]"
                    />
                    {labelDraft && (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setLabelDraft('');
                          onUpdateProp(prop.id, { label: '' });
                          setEditingLabelPropId(null);
                        }}
                        title="Remover rótulo"
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-[#7A6855] hover:bg-[#F3E9D8] cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};
