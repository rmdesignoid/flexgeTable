import { useEffect, useState } from 'react';
import type { PropTypeId } from '../types';
import propPackSheetUrl from '../assets/images/diorama_prop_pack_3x3_1797785062892.jpg';

export interface PropCatalogItem {
  id: PropTypeId;
  name: string;
  shortName: string;
  emoji: string;
  /** Row & column in the 3x3 diorama prop sheet */
  row: number;
  col: number;
  /** Default visual width as a percentage of the 16:9 stage */
  defaultWidthPct: number;
  /** Suggested English vocabulary prompt placeholder */
  labelPlaceholder: string;
}

export const PROP_CATALOG: PropCatalogItem[] = [
  {
    id: 'uk-booth',
    name: 'Cabine Britânica',
    shortName: 'Cabine UK',
    emoji: '☎️',
    row: 0,
    col: 0,
    defaultWidthPct: 6.0,
    labelPlaceholder: 'Phone booth',
  },
  {
    id: 'signpost',
    name: 'Placa de Direção',
    shortName: 'Placa',
    emoji: '🪧',
    row: 0,
    col: 1,
    defaultWidthPct: 5.8,
    labelPlaceholder: 'Turn right!',
  },
  {
    id: 'coffee-cart',
    name: 'Carrinho de Café',
    shortName: 'Café',
    emoji: '☕',
    row: 0,
    col: 2,
    defaultWidthPct: 8.2,
    labelPlaceholder: 'Coffee to go',
  },
  {
    id: 'treasure-chest',
    name: 'Baú do Tesouro',
    shortName: 'Baú',
    emoji: '🪙',
    row: 1,
    col: 0,
    defaultWidthPct: 6.8,
    labelPlaceholder: 'Secret word',
  },
  {
    id: 'suitcase',
    name: 'Mala Vintage',
    shortName: 'Mala',
    emoji: '🧳',
    row: 1,
    col: 1,
    defaultWidthPct: 6.4,
    labelPlaceholder: 'Pack your bag',
  },
  {
    id: 'campfire',
    name: 'Fogueira de Pedra',
    shortName: 'Fogueira',
    emoji: '🔥',
    row: 1,
    col: 2,
    defaultWidthPct: 7.0,
    labelPlaceholder: 'Tell a story',
  },
  {
    id: 'trophy',
    name: 'Troféu Dourado',
    shortName: 'Troféu',
    emoji: '🏆',
    row: 2,
    col: 0,
    defaultWidthPct: 5.6,
    labelPlaceholder: 'Champion!',
  },
  {
    id: 'market-stall',
    name: 'Barraca de Feira',
    shortName: 'Barraca',
    emoji: '🎪',
    row: 2,
    col: 1,
    defaultWidthPct: 8.6,
    labelPlaceholder: 'How much is it?',
  },
  {
    id: 'tree-cluster',
    name: 'Árvores & Flores',
    shortName: 'Árvores',
    emoji: '🌳',
    row: 2,
    col: 2,
    defaultWidthPct: 8.4,
    labelPlaceholder: 'In the park',
  },
];

export function getPropMeta(propType: PropTypeId | string): PropCatalogItem {
  return PROP_CATALOG.find((p) => p.id === propType) || PROP_CATALOG[0];
}

const propSpriteCache = new Map<PropTypeId, string>();
let extractionPromise: Promise<void> | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Extracts all 9 props from the 3x3 diorama sheet on pure white background
 * into crisp, tightly cropped transparent PNG data URLs using edge-only BFS
 * flood-fill (preserving interior whites like awning stripes and highlights).
 */
function extractPropPackSheet(img: HTMLImageElement): Map<PropTypeId, string> {
  const results = new Map<PropTypeId, string>();
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const targetSize = Math.min(1200, Math.max(naturalW, naturalH));
  const scale = Math.min(1, targetSize / Math.max(naturalW, naturalH));
  const w = Math.max(9, Math.round(naturalW * scale));
  const h = Math.max(9, Math.round(naturalH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return results;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  const isBgCandidate = (idx: number): boolean => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return min >= 232 && max - min <= 20;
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

  // Seed BFS from outer perimeter + 3x3 cell divider lines so every cell's white margin clears cleanly
  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
    enqueue(Math.round(h / 3) * w + x);
    enqueue(Math.round((2 * h) / 3) * w + x);
  }
  for (let y = 0; y < h; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
    enqueue(y * w + Math.round(w / 3));
    enqueue(y * w + Math.round((2 * w) / 3));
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
      if (lum > 220 && sat < 24) {
        const factor = Math.max(0, Math.min(1, (246 - lum) / 26));
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const cellW = w / 3;
  const cellH = h / 3;

  for (const item of PROP_CATALOG) {
    const startX = Math.floor(item.col * cellW);
    const endX = Math.ceil((item.col + 1) * cellW);
    const startY = Math.floor(item.row * cellH);
    const endY = Math.ceil((item.row + 1) * cellH);

    let minX = endX;
    let maxX = startX;
    let minY = endY;
    let maxY = startY;

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        if (data[(y * w + x) * 4 + 3] > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) continue;

    const pad = 4;
    const sw = maxX - minX + 1;
    const sh = maxY - minY + 1;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = sw + pad * 2;
    outCanvas.height = sh + pad * 2;
    const oCtx = outCanvas.getContext('2d');
    if (oCtx) {
      oCtx.drawImage(work, minX, minY, sw, sh, pad, pad, sw, sh);
      results.set(item.id, outCanvas.toDataURL('image/png'));
    }
  }

  return results;
}

function ensurePropsExtracted(): Promise<void> {
  if (propSpriteCache.size === PROP_CATALOG.length) return Promise.resolve();
  if (extractionPromise) return extractionPromise;

  extractionPromise = (async () => {
    try {
      const img = await loadImage(propPackSheetUrl);
      const extracted = extractPropPackSheet(img);
      extracted.forEach((url, id) => {
        propSpriteCache.set(id, url);
      });
    } catch {
      // Fallback emoji cards render gracefully if image decoding fails
    }
  })();

  return extractionPromise;
}

export function usePropSprites(): Partial<Record<PropTypeId, string>> {
  const [readyTick, setReadyTick] = useState(0);

  useEffect(() => {
    let active = true;
    ensurePropsExtracted().then(() => {
      if (active) setReadyTick((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, []);

  void readyTick;
  const map: Partial<Record<PropTypeId, string>> = {};
  for (const item of PROP_CATALOG) {
    const url = propSpriteCache.get(item.id);
    if (url) map[item.id] = url;
  }
  return map;
}
