import React, { useEffect } from 'react';

export interface ActiveStickerFx {
  id: number;
  stickerId: string;
  emoji: string;
  label: string;
  targetName: string;
}

interface StickerEffectsOverlayProps {
  effect: ActiveStickerFx | null;
  onComplete: (effectId: number) => void;
}

const STAR_ITEMS = [
  { left: 8, delay: 0, size: 32 },
  { left: 16, delay: 0.18, size: 42 },
  { left: 25, delay: 0.08, size: 28 },
  { left: 34, delay: 0.28, size: 46 },
  { left: 44, delay: 0.05, size: 34 },
  { left: 53, delay: 0.22, size: 48 },
  { left: 62, delay: 0.12, size: 30 },
  { left: 71, delay: 0.3, size: 44 },
  { left: 80, delay: 0.09, size: 36 },
  { left: 89, delay: 0.24, size: 40 },
  { left: 20, delay: 0.42, size: 26 },
  { left: 48, delay: 0.38, size: 38 },
  { left: 76, delay: 0.46, size: 32 },
];

const HEART_ITEMS = [
  { left: 10, delay: 0.05, size: 36, glyph: '💖' },
  { left: 20, delay: 0.22, size: 46, glyph: '💗' },
  { left: 30, delay: 0.1, size: 32, glyph: '💛' },
  { left: 41, delay: 0.32, size: 48, glyph: '💖' },
  { left: 52, delay: 0.04, size: 40, glyph: '🧡' },
  { left: 62, delay: 0.26, size: 44, glyph: '💖' },
  { left: 72, delay: 0.14, size: 34, glyph: '💗' },
  { left: 82, delay: 0.34, size: 46, glyph: '💛' },
  { left: 90, delay: 0.16, size: 36, glyph: '💖' },
  { left: 36, delay: 0.45, size: 30, glyph: '✨' },
  { left: 66, delay: 0.42, size: 30, glyph: '✨' },
];

const FLAME_ITEMS = [
  { left: 6, delay: 0.04, size: 52 },
  { left: 15, delay: 0.18, size: 64 },
  { left: 25, delay: 0.09, size: 58 },
  { left: 36, delay: 0.24, size: 70 },
  { left: 48, delay: 0.06, size: 76 },
  { left: 60, delay: 0.2, size: 66 },
  { left: 71, delay: 0.11, size: 60 },
  { left: 82, delay: 0.26, size: 64 },
  { left: 92, delay: 0.08, size: 54 },
];

const ROCKET_PUFFS = [
  { left: 12, top: 76, delay: 0.18, size: 28 },
  { left: 24, top: 66, delay: 0.32, size: 34 },
  { left: 38, top: 54, delay: 0.48, size: 38 },
  { left: 52, top: 42, delay: 0.64, size: 34 },
  { left: 66, top: 30, delay: 0.8, size: 30 },
  { left: 80, top: 18, delay: 0.95, size: 26 },
];

/**
 * Full-screen pointer-events-none playful celebration stage giving each of the
 * 6 curated stickers its own unmistakable visual spectacle.
 */
export const StickerEffectsOverlay: React.FC<StickerEffectsOverlayProps> = ({
  effect,
  onComplete,
}) => {
  useEffect(() => {
    if (!effect) return;
    const t = window.setTimeout(() => onComplete(effect.id), 2200);
    return () => window.clearTimeout(t);
  }, [effect, onComplete]);

  if (!effect) return null;

  return (
    <div
      key={effect.id}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* 1. STAR: Golden Shooting Star Shower */}
      {effect.stickerId === 'star' && (
        <div className="absolute inset-0">
          {STAR_ITEMS.map((st, idx) => (
            <span
              key={idx}
              style={{
                left: `${st.left}%`,
                top: '-48px',
                fontSize: `${st.size}px`,
                animationDelay: `${st.delay}s`,
              }}
              className="fx-star-fall absolute drop-shadow-[0_6px_12px_rgba(217,119,6,0.45)]"
            >
              {idx % 3 === 0 ? '✨' : '⭐'}
            </span>
          ))}
        </div>
      )}

      {/* 2. ROCKET: Diagonal Liftoff + Spark & Cloud Trail */}
      {effect.stickerId === 'rocket' && (
        <div className="absolute inset-0">
          {ROCKET_PUFFS.map((p, idx) => (
            <span
              key={idx}
              style={{
                left: `${p.left}%`,
                top: `${p.top}%`,
                fontSize: `${p.size}px`,
                animationDelay: `${p.delay}s`,
              }}
              className="fx-rocket-puff absolute -translate-x-1/2 -translate-y-1/2"
            >
              {idx % 2 === 0 ? '💨' : '✨'}
            </span>
          ))}
          <div className="fx-rocket-fly absolute left-0 top-0 text-[84px] sm:text-[98px] drop-shadow-[0_14px_20px_rgba(15,23,42,0.3)]">
            🚀
          </div>
        </div>
      )}

      {/* 3. CROWN: Giant Golden Crown + Rotating Warm Sunburst */}
      {effect.stickerId === 'crown' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div
              className="fx-sunburst-spin w-[260px] h-[260px] rounded-full"
              style={{
                background:
                  'repeating-conic-gradient(from 0deg, rgba(251, 191, 36, 0.45) 0deg 15deg, transparent 15deg 30deg)',
                maskImage: 'radial-gradient(circle, black 35%, transparent 72%)',
                WebkitMaskImage: 'radial-gradient(circle, black 35%, transparent 72%)',
              }}
            />
            <div className="fx-crown-drop absolute text-[96px] sm:text-[112px] drop-shadow-[0_16px_24px_rgba(180,83,9,0.45)]">
              👑
            </div>
          </div>
        </div>
      )}

      {/* 4. FIRE: Stylized Rising Flames Along the Bottom Edge */}
      {effect.stickerId === 'fire' && (
        <div className="absolute inset-x-0 bottom-0 h-[44vh]">
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#F97316]/28 via-[#F59E0B]/10 to-transparent" />
          {FLAME_ITEMS.map((fl, idx) => (
            <span
              key={idx}
              style={{
                left: `${fl.left}%`,
                bottom: '-14px',
                fontSize: `${fl.size}px`,
                animationDelay: `${fl.delay}s`,
              }}
              className="fx-flame-rise absolute -translate-x-1/2 drop-shadow-[0_8px_16px_rgba(234,88,12,0.45)]"
            >
              {idx % 4 === 0 ? '✨' : '🔥'}
            </span>
          ))}
        </div>
      )}

      {/* 5. HEART: Colorful Floating Heart Balloons */}
      {effect.stickerId === 'heart' && (
        <div className="absolute inset-0">
          {HEART_ITEMS.map((h, idx) => (
            <span
              key={idx}
              style={{
                left: `${h.left}%`,
                bottom: '-32px',
                fontSize: `${h.size}px`,
                animationDelay: `${h.delay}s`,
              }}
              className="fx-heart-float absolute drop-shadow-[0_6px_12px_rgba(219,39,119,0.32)]"
            >
              {h.glyph}
            </span>
          ))}
        </div>
      )}

      {/* 6. TARGET: Bullseye Pop + Expanding Golden Pulse Rings */}
      {effect.stickerId === 'target' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div className="fx-bullseye-ring absolute w-28 h-28 rounded-full border-4 border-[#F59E0B]" />
            <div
              className="fx-bullseye-ring absolute w-28 h-28 rounded-full border-4 border-[#10B981]"
              style={{ animationDelay: '0.24s' }}
            />
            <div className="fx-bullseye-pop text-[96px] sm:text-[110px] drop-shadow-[0_14px_22px_rgba(15,23,42,0.32)]">
              🎯
            </div>
          </div>
        </div>
      )}

      {/* Joyful Floating Reward Callout Banner */}
      <div className="fx-banner-pop fixed top-[74px] left-1/2 rounded-full bg-[#FFFBF2]/96 border-2 border-[#F59E0B] px-5 py-2 shadow-xl flex items-center gap-2.5">
        <span className="text-2xl leading-none">{effect.emoji}</span>
        <span className="font-display text-sm sm:text-base font-extrabold text-[#2B2118] whitespace-nowrap">
          {effect.label} para {effect.targetName}!
        </span>
      </div>
    </div>
  );
};
