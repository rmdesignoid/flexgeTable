import { useEffect, useState } from 'react';
import type { AvatarStyle } from '../types';
import catSpriteSheetUrl from '../assets/images/sprite_sheet_cat_1797700656996.jpg';
import corgiSpriteSheetUrl from '../assets/images/sprite_sheet_corgi_1797700658666.jpg';
import owlSpriteSheetUrl from '../assets/images/sprite_sheet_owl_1797700662780.jpg';
import foxSpriteSheetUrl from '../assets/images/sprite_sheet_fox_1797700662530.jpg';

export type CollectibleMascotId = 'cat' | 'explorer' | 'wizard' | 'fox';
export type MascotAnimPose = 'idle' | 'blink' | 'hop' | 'celebrate';

export interface CollectibleMascotMeta {
  id: CollectibleMascotId;
  name: string;
  shortName: string;
  subtitle: string;
  emoji: string;
  accentHex: string;
  sheetUrl: string;
}

export const COLLECTIBLE_MASCOTS: CollectibleMascotMeta[] = [
  {
    id: 'cat',
    name: 'Gatinho Viajante',
    shortName: 'Gatinho',
    subtitle: 'Boina e malinha vintage',
    emoji: '🐱',
    accentHex: '#D97706',
    sheetUrl: catSpriteSheetUrl,
  },
  {
    id: 'explorer',
    name: 'Corgi Explorador',
    shortName: 'Corgi',
    subtitle: 'Mochila de aventura',
    emoji: '🐶',
    accentHex: '#059669',
    sheetUrl: corgiSpriteSheetUrl,
  },
  {
    id: 'wizard',
    name: 'Corujinha Sábia',
    shortName: 'Corujinha',
    subtitle: 'Madeira pintada e óculos',
    emoji: '🦉',
    accentHex: '#9A3412',
    sheetUrl: owlSpriteSheetUrl,
  },
  {
    id: 'fox',
    name: 'Raposinha Aventureira',
    shortName: 'Raposinha',
    subtitle: 'Cerâmica e mapa enrolado',
    emoji: '🦊',
    accentHex: '#0F766E',
    sheetUrl: foxSpriteSheetUrl,
  },
];

export function resolveMascotId(style: AvatarStyle | string | undefined): CollectibleMascotId {
  if (style === 'cat') return 'cat';
  if (style === 'explorer') return 'explorer';
  if (style === 'wizard') return 'wizard';
  if (style === 'fox') return 'fox';
  if (style === 'robot') return 'wizard';
  if (style === 'astronaut') return 'explorer';
  return 'cat';
}

export function getMascotMeta(style: AvatarStyle | string | undefined): CollectibleMascotMeta {
  const id = resolveMascotId(style);
  return COLLECTIBLE_MASCOTS.find((m) => m.id === id) || COLLECTIBLE_MASCOTS[0];
}

export interface ExtractedMascotAssets {
  spriteUrl: string;
  portraitUrl: string;
  frames: Record<MascotAnimPose, string>;
}

const spriteCache = new Map<CollectibleMascotId, ExtractedMascotAssets>();
const inflightPromises = new Map<CollectibleMascotId, Promise<void>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

interface RawFrameSlice {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  pedestalCenterX: number;
}

/**
 * Splits a 4-column horizontal sprite sheet on pure white background into 4
 * transparent, pedestal-aligned animation frames (idle, blink, hop, celebrate)
 * plus a crisp square HUD portrait.
 */
function extractFourFrameSheet(img: HTMLImageElement): ExtractedMascotAssets {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  // High-resolution working canvas (up to 1280px wide -> ~320px per frame, crisp Retina & super fast BFS)
  const scale = Math.min(1, 1280 / naturalW);
  const w = Math.max(4, Math.round(naturalW * scale));
  const h = Math.max(4, Math.round(naturalH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      spriteUrl: img.src,
      portraitUrl: img.src,
      frames: { idle: img.src, blink: img.src, hop: img.src, celebrate: img.src },
    };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  // Edge-only BFS flood-fill removes exterior pure white while keeping interior whites opaque
  const isBgCandidate = (idx: number): boolean => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 230 && max - min <= 22;
  };

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const enqueue = (idx: number) => {
    if (!visited[idx] && isBgCandidate(idx)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(idx - 1);
    if (x < w - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - w);
    if (y < h - 1) enqueue(idx + w);
  }

  for (let i = 0; i < total; i++) {
    if (visited[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Smooth 1px anti-alias edge feathering on bright pixels touching removed background
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      const touchesBg =
        visited[idx - 1] ||
        visited[idx + 1] ||
        visited[idx - w] ||
        visited[idx + w];
      if (!touchesBg) continue;

      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 218 && sat < 26) {
        const factor = Math.max(0, Math.min(1, (246 - lum) / 28));
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Locate the 3 cleanest empty vertical dividers near 25%, 50%, 75% width
  const colInk = new Uint32Array(w);
  for (let x = 0; x < w; x++) {
    let count = 0;
    for (let y = 0; y < h; y++) {
      if (data[(y * w + x) * 4 + 3] > 28) count++;
    }
    colInk[x] = count;
  }

  const findCleanCut = (targetRatio: number): number => {
    const center = Math.round(w * targetRatio);
    const radius = Math.round(w * 0.08);
    let bestX = center;
    let bestInk = Number.MAX_SAFE_INTEGER;
    for (let x = Math.max(2, center - radius); x <= Math.min(w - 3, center + radius); x++) {
      if (colInk[x] < bestInk) {
        bestInk = colInk[x];
        bestX = x;
      }
    }
    return bestX;
  };

  const cuts = [0, findCleanCut(0.25), findCleanCut(0.5), findCleanCut(0.75), w];

  // Measure tight bounding boxes & brushed-brass pedestal center for each of the 4 frames
  const slices: RawFrameSlice[] = [];
  for (let f = 0; f < 4; f++) {
    const startX = cuts[f];
    const endX = cuts[f + 1];
    let minX = endX;
    let maxX = startX;
    let minY = h;
    let maxY = 0;

    for (let y = 0; y < h; y++) {
      for (let x = startX; x < endX; x++) {
        if (data[(y * w + x) * 4 + 3] > 22) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      minX = startX;
      maxX = endX - 1;
      minY = 0;
      maxY = h - 1;
    }

    // Measure horizontal center of the bottom 14% (the brass pedestal) so pedestal stays rock-solid
    const baseTop = Math.max(minY, maxY - Math.round((maxY - minY) * 0.14));
    let baseMinX = maxX;
    let baseMaxX = minX;
    for (let y = baseTop; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (data[(y * w + x) * 4 + 3] > 40) {
          if (x < baseMinX) baseMinX = x;
          if (x > baseMaxX) baseMaxX = x;
        }
      }
    }
    const pedestalCenterX =
      baseMaxX > baseMinX ? (baseMinX + baseMaxX) * 0.5 : (minX + maxX) * 0.5;

    slices.push({ minX, minY, maxX, maxY, pedestalCenterX });
  }

  // Compute unified canvas dimensions so all 4 poses share an identical pedestal anchor
  let maxLeftExtent = 0;
  let maxRightExtent = 0;
  let maxHeight = 0;
  for (const s of slices) {
    maxLeftExtent = Math.max(maxLeftExtent, s.pedestalCenterX - s.minX);
    maxRightExtent = Math.max(maxRightExtent, s.maxX - s.pedestalCenterX);
    maxHeight = Math.max(maxHeight, s.maxY - s.minY + 1);
  }

  const pad = 6;
  const halfW = Math.ceil(Math.max(maxLeftExtent, maxRightExtent)) + pad;
  const normW = Math.max(32, halfW * 2);
  const normH = Math.max(32, Math.ceil(maxHeight) + pad * 2);

  const poseOrder: MascotAnimPose[] = ['idle', 'blink', 'hop', 'celebrate'];
  const frames = {} as Record<MascotAnimPose, string>;

  for (let f = 0; f < 4; f++) {
    const s = slices[f];
    const sw = s.maxX - s.minX + 1;
    const sh = s.maxY - s.minY + 1;

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = normW;
    frameCanvas.height = normH;
    const fCtx = frameCanvas.getContext('2d');
    if (fCtx) {
      const destX = Math.round(normW / 2 - (s.pedestalCenterX - s.minX));
      const destY = Math.round(normH - pad - sh);
      fCtx.drawImage(work, s.minX, s.minY, sw, sh, destX, destY, sw, sh);
    }
    frames[poseOrder[f]] = frameCanvas.toDataURL('image/png');
  }

  // Generate warm square portrait from Frame 1 (idle)
  const s0 = slices[0];
  const sw0 = s0.maxX - s0.minX + 1;
  const sh0 = s0.maxY - s0.minY + 1;
  const portSize = 128;
  const portrait = document.createElement('canvas');
  portrait.width = portSize;
  portrait.height = portSize;
  const pCtx = portrait.getContext('2d');
  if (pCtx) {
    const grad = pCtx.createLinearGradient(0, 0, 0, portSize);
    grad.addColorStop(0, '#FFF8EA');
    grad.addColorStop(1, '#F3E3C6');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, portSize, portSize);

    const cropFocusH = sh0 * 0.64;
    const cropFocusW = Math.min(sw0, cropFocusH * 1.06);
    const fx = s0.minX + (sw0 - cropFocusW) * 0.5;
    const fy = s0.minY + sh0 * 0.01;
    pCtx.drawImage(work, fx, fy, cropFocusW, cropFocusH, 6, 8, portSize - 12, portSize - 10);
  }

  return {
    spriteUrl: frames.idle,
    portraitUrl: portrait.toDataURL('image/png'),
    frames,
  };
}

async function ensureMascotExtracted(meta: CollectibleMascotMeta): Promise<void> {
  if (spriteCache.has(meta.id)) return;
  if (inflightPromises.has(meta.id)) {
    return inflightPromises.get(meta.id)!;
  }
  const promise = (async () => {
    try {
      const img = await loadImage(meta.sheetUrl);
      spriteCache.set(meta.id, extractFourFrameSheet(img));
    } catch {
      // Fallback handled cleanly by SVG figurine renderer in UI components
    }
  })();
  inflightPromises.set(meta.id, promise);
  return promise;
}

export function useMascotSprites(): Record<CollectibleMascotId, ExtractedMascotAssets | undefined> {
  const [readyTick, setReadyTick] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all(COLLECTIBLE_MASCOTS.map((m) => ensureMascotExtracted(m))).then(() => {
      if (active) setReadyTick((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  void readyTick;
  return {
    cat: spriteCache.get('cat'),
    explorer: spriteCache.get('explorer'),
    wizard: spriteCache.get('wizard'),
    fox: spriteCache.get('fox'),
  };
}
