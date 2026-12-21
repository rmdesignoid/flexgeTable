import type { Waypoint2D } from '../components/boards/StorybookMascot';
import type { MapScenarioId } from '../types';
import woodlandCampImg from '../assets/images/map_woodland_camp_1797785062776.jpg';

export const ORIGINAL_ISLAND_IMAGE = '/assets/aistudio/image_a88e5fab.png';

export type MapZoneId = string;

export interface MapSceneZone {
  id: MapZoneId;
  name: string;
  subtitle: string;
  /** Inclusive 0-based tile index range within this scene */
  startIndex: number;
  endIndex: number;
  /** Horizontal focal point (0..100%) within this scene when clicked on the minimap */
  focusX: number;
  focusY: number;
}

export interface MapAmbientGlow {
  x: number; // 0..100% within scene
  y: number; // 0..100% within scene
  size: number; // px diameter
  delaySec?: number;
  tone?: 'lantern' | 'arch';
}

export interface MapSceneConfig {
  id: MapScenarioId;
  title: string;
  tagline: string;
  imageSrc: string;
  imageAlt: string;
  fallbackGradient: string;
  aspectRatio: number;
  tileCoords: Waypoint2D[];
  zones: MapSceneZone[];
  ambientGlows: MapAmbientGlow[];
}

export const DEFAULT_MAP_ID: MapScenarioId = 'coastal-village';

/**
 * Helper to generate smoothly interpolated waypoints along polyline control points.
 */
function interpolateRoadPoints(
  anchors: Waypoint2D[],
  count: number
): Waypoint2D[] {
  if (count <= 1 || anchors.length === 0) return anchors.slice(0, 1);
  if (anchors.length === 1) return Array.from({ length: count }, () => ({ ...anchors[0] }));

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    const d = Math.hypot(anchors[i + 1].x - anchors[i].x, anchors[i + 1].y - anchors[i].y);
    segLengths.push(d);
    totalLen += d;
  }

  const result: Waypoint2D[] = [];
  for (let i = 0; i < count; i++) {
    const targetDist = (i / (count - 1)) * totalLen;
    let accum = 0;
    let placed = false;
    for (let s = 0; s < segLengths.length; s++) {
      const segLen = segLengths[s];
      if (accum + segLen >= targetDist || s === segLengths.length - 1) {
        const localT = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - accum) / segLen)) : 0;
        const a = anchors[s];
        const b = anchors[s + 1];
        result.push({
          x: Number((a.x + (b.x - a.x) * localT).toFixed(2)),
          y: Number((a.y + (b.y - a.y) * localT).toFixed(2)),
        });
        placed = true;
        break;
      }
      accum += segLen;
    }
    if (!placed) {
      const last = anchors[anchors.length - 1];
      result.push({ x: last.x, y: last.y });
    }
  }
  return result;
}

/**
 * Catalog of curated 3D Toy Diorama panoramic scenarios:
 * 1) Ilha Panorâmica & Farol (original beloved island artwork)
 * 2) Acampamento no Bosque
 */
export const SCENARIO_MAPS: MapSceneConfig[] = [
  {
    id: 'coastal-village',
    title: 'Ilha Panorâmica & Farol',
    tagline: 'Travel & Conversation',
    imageSrc: ORIGINAL_ISLAND_IMAGE,
    imageAlt:
      'Diorama 3D Ilha Panorâmica: Porto com píer e veleiro, vila com café e cabine britânica vermelha, ponte de madeira sobre o riacho e Farol com arco dourado',
    fallbackGradient: 'linear-gradient(160deg, #5EB7C2 0%, #7CCAC8 52%, #449BAE 100%)',
    aspectRatio: 16 / 9,
    tileCoords: interpolateRoadPoints(
      [
        { x: 8.2, y: 51.6 }, // 0: GO (Porto / início da estrada acima do píer)
        { x: 18.0, y: 52.8 }, // curva suave acima do píer
        { x: 27.5, y: 56.6 }, // entrada da estrada da vila
        { x: 38.5, y: 56.2 }, // frente da casa da vila
        { x: 47.5, y: 52.6 }, // frente à cabine telefônica vermelha
        { x: 57.5, y: 50.0 }, // entrada da ponte de madeira
        { x: 64.2, y: 48.2 }, // centro da ponte sobre o riacho
        { x: 71.5, y: 50.4 }, // saída da ponte para o bosque
        { x: 81.5, y: 52.6 }, // reta final rumo à colina
        { x: 91.6, y: 51.4 }, // 17: FIN (Arco Dourado ao pé do Farol)
      ],
      18
    ),
    zones: [
      {
        id: 'porto',
        name: 'Porto',
        subtitle: 'Warm-up',
        startIndex: 0,
        endIndex: 4,
        focusX: 18.0,
        focusY: 54.0,
      },
      {
        id: 'vila',
        name: 'Vila',
        subtitle: 'Vocabulary',
        startIndex: 5,
        endIndex: 9,
        focusX: 40.5,
        focusY: 53.0,
      },
      {
        id: 'bosque',
        name: 'Bosque',
        subtitle: 'Speaking',
        startIndex: 10,
        endIndex: 13,
        focusX: 64.5,
        focusY: 50.0,
      },
      {
        id: 'farol',
        name: 'Farol',
        subtitle: 'Final',
        startIndex: 14,
        endIndex: 17,
        focusX: 86.5,
        focusY: 46.0,
      },
    ],
    ambientGlows: [
      { x: 89.4, y: 15.6, size: 78, delaySec: 0, tone: 'lantern' }, // Topo do farol
      { x: 93.4, y: 47.2, size: 84, delaySec: 1.3, tone: 'arch' }, // Arco dourado
    ],
  },
  {
    id: 'woodland-camp',
    title: 'Acampamento no Bosque',
    tagline: 'Storytelling & Adventure',
    imageSrc: woodlandCampImg,
    imageAlt:
      'Diorama 3D Acampamento no Bosque sem ponte: entrada da trilha de pinheiros, barraca de acampamento, lagoa turquesa ao lado do caminho plano e cabana de madeira',
    fallbackGradient: 'linear-gradient(160deg, #9CC58E 0%, #83B178 52%, #5D8B58 100%)',
    aspectRatio: 16 / 9,
    tileCoords: interpolateRoadPoints(
      [
        { x: 12.6, y: 65.8 }, // 0: GO (placa Forest Trail)
        { x: 21.5, y: 68.5 }, // entrada na trilha plana
        { x: 48.0, y: 68.8 }, // entre a barraca e a lagoa
        { x: 76.5, y: 68.4 }, // reta final do gramado
        { x: 87.2, y: 65.2 }, // 17: FIN (varanda da Cabana)
      ],
      18
    ),
    zones: [
      {
        id: 'trilha',
        name: 'Trilha',
        subtitle: 'Warm-up',
        startIndex: 0,
        endIndex: 4,
        focusX: 19.0,
        focusY: 62.0,
      },
      {
        id: 'barraca',
        name: 'Barraca',
        subtitle: 'Vocabulary',
        startIndex: 5,
        endIndex: 9,
        focusX: 38.0,
        focusY: 58.0,
      },
      {
        id: 'lagoa',
        name: 'Lagoa',
        subtitle: 'Speaking',
        startIndex: 10,
        endIndex: 13,
        focusX: 62.0,
        focusY: 58.0,
      },
      {
        id: 'cabana',
        name: 'Cabana',
        subtitle: 'Final',
        startIndex: 14,
        endIndex: 17,
        focusX: 83.0,
        focusY: 56.0,
      },
    ],
    ambientGlows: [
      { x: 43.2, y: 52.0, size: 58, delaySec: 0.4, tone: 'lantern' }, // Lampião da barraca
      { x: 84.5, y: 55.0, size: 74, delaySec: 1.5, tone: 'arch' }, // Varanda da cabana
    ],
  },
];

export const MAP_SCENES = SCENARIO_MAPS;

export interface PanoramicWorld {
  mapId: MapScenarioId;
  scenes: MapSceneConfig[];
  totalAspectRatio: number;
  waypoints: Waypoint2D[];
  zones: MapSceneZone[];
  ambientGlows: MapAmbientGlow[];
}

export function resolveMapId(mapId?: string): MapScenarioId {
  if (mapId === 'woodland-camp') {
    return 'woodland-camp';
  }
  return DEFAULT_MAP_ID;
}

export function getMapSceneById(mapId?: string): MapSceneConfig {
  const id = resolveMapId(mapId);
  return SCENARIO_MAPS.find((m) => m.id === id) || SCENARIO_MAPS[0];
}

/**
 * Stitches 1 or more horizontal scenes into a single unified world coordinate space (0..100% X).
 */
export function buildPanoramicWorld(scenes: MapSceneConfig[]): PanoramicWorld {
  const safeScenes = scenes.length > 0 ? scenes : [SCENARIO_MAPS[0]];
  const count = safeScenes.length;
  const totalAspectRatio = safeScenes.reduce((acc, s) => acc + s.aspectRatio, 0);

  const waypoints: Waypoint2D[] = [];
  const zones: MapSceneZone[] = [];
  const ambientGlows: MapAmbientGlow[] = [];

  let tileOffset = 0;
  safeScenes.forEach((scene, sceneIdx) => {
    const toWorldX = (localX: number) => (sceneIdx * 100 + localX) / count;

    scene.tileCoords.forEach((pt) => {
      waypoints.push({ x: toWorldX(pt.x), y: pt.y });
    });

    scene.zones.forEach((z) => {
      zones.push({
        ...z,
        startIndex: z.startIndex + tileOffset,
        endIndex: z.endIndex + tileOffset,
        focusX: toWorldX(z.focusX),
        focusY: z.focusY,
      });
    });

    scene.ambientGlows.forEach((g) => {
      ambientGlows.push({
        ...g,
        x: toWorldX(g.x),
      });
    });

    tileOffset += scene.tileCoords.length;
  });

  return {
    mapId: safeScenes[0].id,
    scenes: safeScenes,
    totalAspectRatio,
    waypoints,
    zones,
    ambientGlows,
  };
}

const WORLD_CACHE = new Map<MapScenarioId, PanoramicWorld>();
for (const scene of SCENARIO_MAPS) {
  WORLD_CACHE.set(scene.id, buildPanoramicWorld([scene]));
}

export function getScenarioWorld(mapId?: string): PanoramicWorld {
  const resolved = resolveMapId(mapId);
  return WORLD_CACHE.get(resolved) || WORLD_CACHE.get(DEFAULT_MAP_ID)!;
}

export const PANORAMIC_WORLD = getScenarioWorld(DEFAULT_MAP_ID);

/**
 * Gracefully maps any board tile index onto the active scenario waypoints.
 */
export function resolvePanoramicWaypointIndex(
  tileIndex: number,
  totalTiles: number,
  world: PanoramicWorld = PANORAMIC_WORLD
): number {
  const maxWp = world.waypoints.length - 1;
  if (totalTiles <= 1 || maxWp <= 0) return 0;
  const clamped = Math.max(0, Math.min(totalTiles - 1, tileIndex));
  if (totalTiles === world.waypoints.length) return clamped;
  if (clamped === totalTiles - 1) return maxWp;
  return Math.round((clamped / (totalTiles - 1)) * maxWp);
}

export function getPanoramicZoneForTile(
  tileIndex: number,
  totalTiles: number,
  world: PanoramicWorld = PANORAMIC_WORLD
): MapSceneZone {
  const mappedIdx = resolvePanoramicWaypointIndex(tileIndex, totalTiles, world);
  return (
    world.zones.find((z) => mappedIdx >= z.startIndex && mappedIdx <= z.endIndex) ||
    world.zones[world.zones.length - 1]
  );
}

/**
 * Determines which side of the screen the focused mascot stands on when a Challenge Card opens.
 */
export function getPanoramicFocusSide(
  tileIndex: number,
  totalTiles = 18,
  customX?: number,
  world: PanoramicWorld = PANORAMIC_WORLD
): 'left' | 'right' {
  if (typeof customX === 'number' && Number.isFinite(customX)) {
    return customX > 52 ? 'right' : 'left';
  }
  const mappedIdx = resolvePanoramicWaypointIndex(tileIndex, totalTiles, world);
  const pt = world.waypoints[mappedIdx] || world.waypoints[0];
  return pt.x > 52 ? 'right' : 'left';
}

/**
 * Resolves the active stage coordinate for a trail tile, preferring teacher-customized
 * (x, y) overrides when present and falling back cleanly to the selected scenario's road path.
 */
export function resolveTileCoord(
  tile: { x?: number; y?: number } | undefined,
  idx: number,
  totalTiles: number,
  world: PanoramicWorld = PANORAMIC_WORLD
): Waypoint2D {
  if (
    tile &&
    typeof tile.x === 'number' &&
    Number.isFinite(tile.x) &&
    typeof tile.y === 'number' &&
    Number.isFinite(tile.y)
  ) {
    return { x: tile.x, y: tile.y };
  }
  const mappedIdx = resolvePanoramicWaypointIndex(idx, totalTiles, world);
  return (
    world.waypoints[mappedIdx] ||
    world.waypoints[world.waypoints.length - 1]
  );
}

/**
 * Evenly distributes the horizontal X spacing across all tiles between the first and last
 * tile while strictly preserving every tile's current vertical Y position.
 */
export function balanceTileHorizontalSpacing<T extends { x?: number; y?: number }>(
  tiles: T[],
  world: PanoramicWorld = PANORAMIC_WORLD
): T[] {
  if (tiles.length < 2) return tiles;
  const resolved = tiles.map((t, i) => resolveTileCoord(t, i, tiles.length, world));

  let startX = resolved[0].x;
  let endX = resolved[resolved.length - 1].x;
  if (Math.abs(endX - startX) < 12) {
    const xs = resolved.map((pt) => pt.x);
    startX = Math.min(...xs);
    endX = Math.max(...xs);
  }
  if (Math.abs(endX - startX) < 12) {
    startX = 14.0;
    endX = 88.0;
  }

  const lastIdx = tiles.length - 1;
  return tiles.map((tile, i) => {
    const balancedX = Number((startX + (i / lastIdx) * (endX - startX)).toFixed(2));
    const preservedY = Number(resolved[i].y.toFixed(2));
    return {
      ...tile,
      x: Math.max(4, Math.min(96, balancedX)),
      y: preservedY,
    };
  });
}

/**
 * Removes custom (x, y) overrides from all tiles so the board snaps back to the active scenario road.
 */
export function resetTileCustomPositions<T extends { x?: number; y?: number }>(tiles: T[]): T[] {
  return tiles.map((tile) => {
    const copy = { ...tile };
    delete copy.x;
    delete copy.y;
    return copy;
  });
}
