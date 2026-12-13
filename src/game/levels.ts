/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BadnikEntity,
  BadnikKind,
  CheckpointEntity,
  LoopStructure,
  MonitorContent,
  MonitorEntity,
  MovingPlatformEntity,
  RingEntity,
  SonicStageData,
  SpringDirection,
  SpringEntity,
  TerrainTile,
  ZoneTheme,
} from './types.ts';

export interface StageCatalogEntry {
  id: string;
  zoneName: string;
  actNumber: 1 | 2 | 3;
  theme: ZoneTheme;
  subtitle: string;
}

export const STAGE_CATALOG: readonly StageCatalogEntry[] = [
  {
    id: 'green_hill_1',
    zoneName: 'GREEN HILL',
    actNumber: 1,
    theme: 'green_hill',
    subtitle: 'Loops 360°, pontes colapsáveis e cachoeiras',
  },
  {
    id: 'green_hill_2',
    zoneName: 'GREEN HILL',
    actNumber: 2,
    theme: 'green_hill',
    subtitle: 'Molas de canyon e Chefe Eggman Wrecking Ball',
  },
  {
    id: 'marble_1',
    zoneName: 'MARBLE',
    actNumber: 1,
    theme: 'marble',
    subtitle: 'Ruínas antigas, lava fervente e blocos móveis',
  },
  {
    id: 'ice_cap_1',
    zoneName: 'ICE CAP',
    actNumber: 1,
    theme: 'ice_cap',
    subtitle: 'Rampas de gelo velozes com trilha MIDI original',
  },
  {
    id: 'star_light_1',
    zoneName: 'STAR LIGHT',
    actNumber: 1,
    theme: 'star_light',
    subtitle: 'Torres noturnas, propulsores e Batalha Final',
  },
];

function createEmptyGrid(w: number, h: number): TerrainTile[][] {
  const grid: TerrainTile[][] = [];
  for (let y = 0; y < h; y++) {
    const row: TerrainTile[] = [];
    for (let x = 0; x < w; x++) {
      row.push({ kind: 'empty' });
    }
    grid.push(row);
  }
  return grid;
}

function fillSolidRect(
  tiles: TerrainTile[][],
  tx1: number,
  ty1: number,
  tx2: number,
  ty2: number,
  kind: TerrainTile['kind'] = 'solid'
) {
  const h = tiles.length;
  const w = tiles[0]?.length ?? 0;
  for (let ty = Math.max(0, ty1); ty <= Math.min(h - 1, ty2); ty++) {
    for (let tx = Math.max(0, tx1); tx <= Math.min(w - 1, tx2); tx++) {
      tiles[ty][tx] = {
        kind,
        topDecor: ty === ty1 && (kind === 'solid' || kind === 'collapse'),
      };
    }
  }
}

function makeSlopeTile(startH: number, endH: number): TerrainTile {
  const heights: number[] = [];
  for (let col = 0; col < 16; col++) {
    const t = (col + 0.5) / 16;
    heights.push(Math.max(1, Math.min(16, Math.round(startH + (endH - startH) * t))));
  }
  const dy = -(endH - startH);
  const angle = Math.atan2(dy, 16);
  return { kind: 'slope', heights, angle, topDecor: true };
}

function paintHillSlope(
  tiles: TerrainTile[][],
  startTx: number,
  baseFloorTy: number,
  widthTiles: number,
  peakRiseTiles: number
) {
  const totalPx = widthTiles * 16;
  const maxRisePx = peakRiseTiles * 16;
  for (let dx = 0; dx < widthTiles; dx++) {
    const tx = startTx + dx;
    if (tx < 0 || tx >= (tiles[0]?.length ?? 0)) continue;

    const x0 = dx * 16;
    const x1 = (dx + 1) * 16;
    const h0 = Math.sin((x0 / totalPx) * Math.PI) * maxRisePx;
    const h1 = Math.sin((x1 / totalPx) * Math.PI) * maxRisePx;

    const midH = (h0 + h1) * 0.5;
    const topTy = Math.floor(baseFloorTy - midH / 16);
    const localStart = Math.max(1, Math.min(16, Math.round(h0 - (baseFloorTy - topTy - 1) * 16)));
    const localEnd = Math.max(1, Math.min(16, Math.round(h1 - (baseFloorTy - topTy - 1) * 16)));

    if (topTy >= 0 && topTy < tiles.length) {
      tiles[topTy][tx] = makeSlopeTile(localStart, localEnd);
    }
    fillSolidRect(tiles, tx, topTy + 1, tx, tiles.length - 1, 'solid');
    if (tiles[topTy + 1]?.[tx]) {
      tiles[topTy + 1][tx].topDecor = false;
    }
  }
}

function addRingRow(rings: RingEntity[], nextId: () => number, x: number, y: number, count: number, spacing: number = 22) {
  for (let i = 0; i < count; i++) {
    rings.push({ id: nextId(), x: x + i * spacing, y, collected: false });
  }
}

function addRingArc(rings: RingEntity[], nextId: () => number, cx: number, cy: number, radius: number, startDeg: number, endDeg: number, count: number) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const rad = ((startDeg + (endDeg - startDeg) * t) * Math.PI) / 180;
    rings.push({
      id: nextId(),
      x: Math.round(cx + Math.cos(rad) * radius),
      y: Math.round(cy + Math.sin(rad) * radius),
      collected: false,
    });
  }
}

function makeBadnik(
  id: number,
  kind: BadnikKind,
  x: number,
  y: number,
  patrolRange: number = 64
): BadnikEntity {
  return {
    id,
    kind,
    x,
    y,
    vx: kind === 'chopper' ? 0 : -0.9,
    vy: 0,
    width: 22,
    height: 20,
    startX: x,
    startY: y,
    patrolRange,
    facing: 'left',
    alive: true,
    timer: 0,
    shootCooldown: 90,
    phase: 0,
  };
}

function makeMonitor(id: number, x: number, y: number, content: MonitorContent): MonitorEntity {
  return { id, x, y, content, broken: false, breakTimer: 0 };
}

function makeSpring(
  id: number,
  x: number,
  y: number,
  color: 'red' | 'yellow' = 'red',
  dir: SpringDirection = 'up'
): SpringEntity {
  return {
    id,
    x,
    y,
    color,
    dir,
    power: color === 'red' ? 11.2 : 8.2,
    bounceTimer: 0,
  };
}

function createGreenHillAct1(): SonicStageData {
  const widthTiles = 260;
  const heightTiles = 26;
  const floorTy = 19;
  const tiles = createEmptyGrid(widthTiles, heightTiles);
  let entitySeq = 1;
  const nextId = () => entitySeq++;

  const rings: RingEntity[] = [];
  const monitors: MonitorEntity[] = [];
  const springs: SpringEntity[] = [];
  const badniks: BadnikEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];
  const loops: LoopStructure[] = [];

  // Opening flat + rolling hill
  fillSolidRect(tiles, 0, floorTy, 26, heightTiles - 1);
  addRingRow(rings, nextId, 180, floorTy * 16 - 20, 5);
  monitors.push(makeMonitor(nextId(), 310, floorTy * 16 - 24, 'rings_10'));
  monitors.push(makeMonitor(nextId(), 368, floorTy * 16 - 24, 'shield_flame'));

  // Smooth hill #1
  paintHillSlope(tiles, 26, floorTy, 14, 2.5);
  addRingArc(rings, nextId, 33 * 16, (floorTy - 3) * 16, 46, -155, -25, 5);
  badniks.push(makeBadnik(nextId(), 'motobug', 42 * 16, floorTy * 16 - 12, 48));

  fillSolidRect(tiles, 40, floorTy, 66, heightTiles - 1);
  // Overhead platform with Shield Monitor
  fillSolidRect(tiles, 48, floorTy - 5, 55, floorTy - 5, 'platform');
  monitors.push(makeMonitor(nextId(), 51 * 16, (floorTy - 5) * 16 - 24, 'shield_classic'));
  monitors.push(makeMonitor(nextId(), 60 * 16, floorTy * 16 - 24, 'shield_lightning'));
  springs.push(makeSpring(nextId(), 45 * 16, floorTy * 16 - 16, 'yellow', 'up'));

  // Collapsing bridge over stream gap
  fillSolidRect(tiles, 67, floorTy, 73, floorTy, 'bridge');
  addRingRow(rings, nextId, 67 * 16 + 8, (floorTy - 2) * 16, 4);
  badniks.push(makeBadnik(nextId(), 'chopper', 70 * 16, floorTy * 16 + 24, 0));

  // Runway into 360 Loop #1
  fillSolidRect(tiles, 74, floorTy, 128, heightTiles - 1);
  tiles[floorTy - 1][80] = { kind: 'boost_right' };
  addRingRow(rings, nextId, 82 * 16, floorTy * 16 - 18, 4);

  const loop1: LoopStructure = {
    id: 'gh1_loop1',
    cx: 96 * 16,
    cy: floorTy * 16 - 74,
    radius: 74,
    floorY: floorTy * 16,
  };
  loops.push(loop1);
  addRingArc(rings, nextId, loop1.cx, loop1.cy, loop1.radius - 18, 200, 340, 5);

  // Post-loop cliff + checkpoint
  checkpoints.push({ id: nextId(), x: 112 * 16, y: floorTy * 16, activated: false, spinTimer: 0 });
  monitors.push(makeMonitor(nextId(), 115 * 16, floorTy * 16 - 24, 'shield_bubble'));
  badniks.push(makeBadnik(nextId(), 'buzzbomber', 118 * 16, (floorTy - 5) * 16, 72));
  monitors.push(makeMonitor(nextId(), 122 * 16, floorTy * 16 - 24, 'speed_shoes'));

  // High / Low split canyon
  fillSolidRect(tiles, 129, floorTy + 2, 168, heightTiles - 1);
  // Collapsing cliff upper route
  fillSolidRect(tiles, 134, floorTy - 4, 144, floorTy - 4, 'collapse');
  addRingRow(rings, nextId, 135 * 16, (floorTy - 5) * 16 - 8, 5);
  monitors.push(makeMonitor(nextId(), 148 * 16, (floorTy - 5) * 16 - 24, 'invincibility'));
  fillSolidRect(tiles, 146, floorTy - 5, 155, floorTy - 5, 'platform');
  badniks.push(makeBadnik(nextId(), 'crabmeat', 142 * 16, (floorTy + 2) * 16 - 12, 64));
  springs.push(makeSpring(nextId(), 162 * 16, (floorTy + 2) * 16 - 16, 'red', 'up'));

  // Giant Chaos Emerald Ring tucked on high bonus ledge!
  fillSolidRect(tiles, 158, floorTy - 8, 167, floorTy - 8, 'platform');
  addRingRow(rings, nextId, 159 * 16, (floorTy - 9) * 16 - 4, 3);

  // Second rolling hill + 360 Loop #2
  fillSolidRect(tiles, 169, floorTy, 259, heightTiles - 1);
  paintHillSlope(tiles, 172, floorTy, 14, 3);
  tiles[floorTy - 1][190] = { kind: 'boost_right' };

  const loop2: LoopStructure = {
    id: 'gh1_loop2',
    cx: 205 * 16,
    cy: floorTy * 16 - 78,
    radius: 78,
    floorY: floorTy * 16,
  };
  loops.push(loop2);
  addRingArc(rings, nextId, loop2.cx, loop2.cy, loop2.radius - 18, 200, 340, 5);

  badniks.push(makeBadnik(nextId(), 'motobug', 222 * 16, floorTy * 16 - 12, 64));
  monitors.push(makeMonitor(nextId(), 230 * 16, floorTy * 16 - 24, 'extra_life'));
  addRingRow(rings, nextId, 234 * 16, floorTy * 16 - 20, 6);

  return {
    id: 'green_hill_1',
    zoneName: 'GREEN HILL',
    actNumber: 1,
    theme: 'green_hill',
    widthTiles,
    heightTiles,
    tiles,
    loops,
    rings,
    monitors,
    springs,
    badniks,
    platforms,
    checkpoints,
    signpost: { x: 248 * 16, y: floorTy * 16, triggered: false, spinTimer: 0, settled: false },
    giantRing: { x: 163 * 16, y: (floorTy - 10) * 16, collected: false, emeraldIndex: 0 },
    boss: null,
    waterLevelY: null,
    spawnX: 64,
    spawnY: floorTy * 16 - 16,
    timeLimitSec: 599,
    musicTrack: 'green_hill',
    nextStageId: 'green_hill_2',
  };
}

function createGreenHillAct2(): SonicStageData {
  const widthTiles = 250;
  const heightTiles = 26;
  const floorTy = 19;
  const tiles = createEmptyGrid(widthTiles, heightTiles);
  let entitySeq = 1000;
  const nextId = () => entitySeq++;

  const rings: RingEntity[] = [];
  const monitors: MonitorEntity[] = [];
  const springs: SpringEntity[] = [];
  const badniks: BadnikEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];
  const loops: LoopStructure[] = [];

  fillSolidRect(tiles, 0, floorTy, 42, heightTiles - 1);
  addRingRow(rings, nextId, 160, floorTy * 16 - 20, 6);
  monitors.push(makeMonitor(nextId(), 24 * 16, floorTy * 16 - 24, 'shield_lightning'));
  badniks.push(makeBadnik(nextId(), 'motobug', 32 * 16, floorTy * 16 - 12, 56));

  // Canyon spring jumps + moving platform
  platforms.push({
    id: nextId(),
    x: 47 * 16,
    y: (floorTy - 2) * 16,
    width: 48,
    height: 12,
    originX: 47 * 16,
    originY: (floorTy - 2) * 16,
    axis: 'x',
    amplitude: 40,
    speed: 0.035,
    phase: 0,
    prevX: 47 * 16,
    prevY: (floorTy - 2) * 16,
  });
  addRingRow(rings, nextId, 46 * 16, (floorTy - 5) * 16, 4);

  fillSolidRect(tiles, 56, floorTy - 2, 96, heightTiles - 1);
  badniks.push(makeBadnik(nextId(), 'crabmeat', 64 * 16, (floorTy - 2) * 16 - 12, 48));
  tiles[floorTy - 3][74] = { kind: 'boost_right' };

  const loop: LoopStructure = {
    id: 'gh2_loop',
    cx: 86 * 16,
    cy: (floorTy - 2) * 16 - 72,
    radius: 72,
    floorY: (floorTy - 2) * 16,
  };
  loops.push(loop);
  addRingArc(rings, nextId, loop.cx, loop.cy, loop.radius - 16, 200, 340, 5);

  // Spikes hazard & bridge
  fillSolidRect(tiles, 97, floorTy, 152, heightTiles - 1);
  tiles[floorTy - 1][105] = { kind: 'spikes_up' };
  tiles[floorTy - 1][106] = { kind: 'spikes_up' };
  monitors.push(makeMonitor(nextId(), 112 * 16, floorTy * 16 - 24, 'rings_10'));
  checkpoints.push({ id: nextId(), x: 124 * 16, y: floorTy * 16, activated: false, spinTimer: 0 });
  paintHillSlope(tiles, 128, floorTy, 16, 2.5);
  badniks.push(makeBadnik(nextId(), 'buzzbomber', 140 * 16, (floorTy - 6) * 16, 64));

  // Pre-boss supply + Boss Arena!
  fillSolidRect(tiles, 153, floorTy, 249, heightTiles - 1);
  monitors.push(makeMonitor(nextId(), 168 * 16, floorTy * 16 - 24, 'shield_classic'));
  addRingRow(rings, nextId, 174 * 16, floorTy * 16 - 20, 6);
  // Boss arena walls / ledges
  fillSolidRect(tiles, 198, floorTy - 4, 204, floorTy - 4, 'platform');
  fillSolidRect(tiles, 224, floorTy - 4, 230, floorTy - 4, 'platform');

  return {
    id: 'green_hill_2',
    zoneName: 'GREEN HILL',
    actNumber: 2,
    theme: 'green_hill',
    widthTiles,
    heightTiles,
    tiles,
    loops,
    rings,
    monitors,
    springs,
    badniks,
    platforms,
    checkpoints,
    signpost: null,
    giantRing: { x: 118 * 16, y: (floorTy - 7) * 16, collected: false, emeraldIndex: 1 },
    boss: {
      active: false,
      defeated: false,
      arenaMinX: 194 * 16,
      arenaMaxX: 234 * 16,
      x: 218 * 16,
      y: (floorTy - 7) * 16,
      vx: -1.4,
      vy: 0,
      hp: 8,
      maxHp: 8,
      hitFlash: 0,
      invulnTimer: 0,
      phaseTimer: 0,
      kind: 'wrecking_ball',
      ballAngle: 0,
      ballLength: 56,
      explodeTimer: 0,
    },
    waterLevelY: null,
    spawnX: 64,
    spawnY: floorTy * 16 - 16,
    timeLimitSec: 599,
    musicTrack: 'green_hill',
    nextStageId: 'marble_1',
  };
}

function createMarbleAct1(): SonicStageData {
  const widthTiles = 240;
  const heightTiles = 26;
  const floorTy = 19;
  const tiles = createEmptyGrid(widthTiles, heightTiles);
  let entitySeq = 2000;
  const nextId = () => entitySeq++;

  const rings: RingEntity[] = [];
  const monitors: MonitorEntity[] = [];
  const springs: SpringEntity[] = [];
  const badniks: BadnikEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];

  fillSolidRect(tiles, 0, floorTy, 44, heightTiles - 1);
  addRingRow(rings, nextId, 180, floorTy * 16 - 20, 5);
  monitors.push(makeMonitor(nextId(), 26 * 16, floorTy * 16 - 24, 'shield_flame'));
  badniks.push(makeBadnik(nextId(), 'caterkiller', 34 * 16, floorTy * 16 - 12, 64));

  // Lava basin #1 with floating marble blocks
  fillSolidRect(tiles, 45, floorTy + 2, 84, heightTiles - 1, 'lava');
  platforms.push(
    {
      id: nextId(),
      x: 49 * 16,
      y: (floorTy - 1) * 16,
      width: 48,
      height: 14,
      originX: 49 * 16,
      originY: (floorTy - 1) * 16,
      axis: 'y',
      amplitude: 28,
      speed: 0.04,
      prevX: 49 * 16,
      prevY: (floorTy - 1) * 16,
      phase: 0,
    },
    {
      id: nextId(),
      x: 59 * 16,
      y: (floorTy - 2) * 16,
      width: 48,
      height: 14,
      originX: 59 * 16,
      originY: (floorTy - 2) * 16,
      axis: 'x',
      amplitude: 44,
      speed: 0.035,
      prevX: 59 * 16,
      prevY: (floorTy - 2) * 16,
      phase: 1.5,
    },
    {
      id: nextId(),
      x: 72 * 16,
      y: (floorTy - 2) * 16,
      width: 48,
      height: 14,
      originX: 72 * 16,
      originY: (floorTy - 2) * 16,
      axis: 'y',
      amplitude: 24,
      speed: 0.045,
      prevX: 72 * 16,
      prevY: (floorTy - 2) * 16,
      phase: 3.1,
    }
  );
  addRingRow(rings, nextId, 58 * 16, (floorTy - 5) * 16, 6);

  // Temple corridor with spikes & crushers
  fillSolidRect(tiles, 85, floorTy, 145, heightTiles - 1);
  checkpoints.push({ id: nextId(), x: 94 * 16, y: floorTy * 16, activated: false, spinTimer: 0 });
  tiles[floorTy - 1][104] = { kind: 'spikes_up' };
  tiles[floorTy - 1][105] = { kind: 'spikes_up' };
  monitors.push(makeMonitor(nextId(), 114 * 16, floorTy * 16 - 24, 'rings_10'));
  badniks.push(makeBadnik(nextId(), 'crabmeat', 124 * 16, floorTy * 16 - 12, 70));
  platforms.push({
    id: nextId(),
    x: 132 * 16,
    y: (floorTy - 5) * 16,
    width: 32,
    height: 24,
    originX: 132 * 16,
    originY: (floorTy - 5) * 16,
    axis: 'y',
    amplitude: 34,
    speed: 0.055,
    phase: 0,
    prevX: 132 * 16,
    prevY: (floorTy - 5) * 16,
    crusher: true,
  });

  // Lava jump #2 + hill sprint
  fillSolidRect(tiles, 146, floorTy + 2, 174, heightTiles - 1, 'lava');
  fillSolidRect(tiles, 152, floorTy - 1, 157, floorTy - 1, 'platform');
  fillSolidRect(tiles, 163, floorTy - 2, 168, floorTy - 2, 'platform');
  monitors.push(makeMonitor(nextId(), 165 * 16, (floorTy - 2) * 16 - 24, 'invincibility'));

  fillSolidRect(tiles, 175, floorTy, 239, heightTiles - 1);
  paintHillSlope(tiles, 182, floorTy, 14, 2.5);
  badniks.push(makeBadnik(nextId(), 'buzzbomber', 204 * 16, (floorTy - 6) * 16, 64));
  addRingRow(rings, nextId, 208 * 16, floorTy * 16 - 20, 6);

  return {
    id: 'marble_1',
    zoneName: 'MARBLE',
    actNumber: 1,
    theme: 'marble',
    widthTiles,
    heightTiles,
    tiles,
    loops: [],
    rings,
    monitors,
    springs,
    badniks,
    platforms,
    checkpoints,
    signpost: { x: 226 * 16, y: floorTy * 16, triggered: false, spinTimer: 0, settled: false },
    giantRing: { x: 154 * 16, y: (floorTy - 6) * 16, collected: false, emeraldIndex: 2 },
    boss: null,
    waterLevelY: null,
    spawnX: 64,
    spawnY: floorTy * 16 - 16,
    timeLimitSec: 599,
    musicTrack: 'marble',
    nextStageId: 'ice_cap_1',
  };
}

function createIceCapAct1(): SonicStageData {
  const widthTiles = 260;
  const heightTiles = 26;
  const floorTy = 19;
  const tiles = createEmptyGrid(widthTiles, heightTiles);
  let entitySeq = 3000;
  const nextId = () => entitySeq++;

  const rings: RingEntity[] = [];
  const monitors: MonitorEntity[] = [];
  const springs: SpringEntity[] = [];
  const badniks: BadnikEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];
  const loops: LoopStructure[] = [];

  // Elevated icy start ramp for exhilarating downhill speed!
  fillSolidRect(tiles, 0, floorTy - 4, 22, heightTiles - 1, 'ice');
  tiles[floorTy - 5][16] = { kind: 'boost_right' };
  addRingRow(rings, nextId, 160, (floorTy - 4) * 16 - 20, 6);

  // Downhill step slopes
  for (let i = 0; i < 16; i++) {
    const tx = 22 + i;
    const drop = Math.floor(i / 4);
    const ty = floorTy - 4 + drop;
    tiles[ty][tx] = makeSlopeTile(16 - (i % 4) * 4, 12 - (i % 4) * 4);
    fillSolidRect(tiles, tx, ty + 1, tx, heightTiles - 1, 'ice');
  }

  fillSolidRect(tiles, 38, floorTy, 120, heightTiles - 1, 'ice');
  addRingRow(rings, nextId, 44 * 16, floorTy * 16 - 20, 6);
  monitors.push(makeMonitor(nextId(), 56 * 16, floorTy * 16 - 24, 'shield_bubble'));

  const iceLoop: LoopStructure = {
    id: 'ic_loop',
    cx: 82 * 16,
    cy: floorTy * 16 - 76,
    radius: 76,
    floorY: floorTy * 16,
  };
  loops.push(iceLoop);
  addRingArc(rings, nextId, iceLoop.cx, iceLoop.cy, iceLoop.radius - 18, 200, 340, 5);

  checkpoints.push({ id: nextId(), x: 102 * 16, y: floorTy * 16, activated: false, spinTimer: 0 });
  badniks.push(makeBadnik(nextId(), 'orbinaut', 110 * 16, (floorTy - 4) * 16, 56));

  // Partially submerged icy lake section
  fillSolidRect(tiles, 121, floorTy + 3, 175, heightTiles - 1, 'ice');
  fillSolidRect(tiles, 130, floorTy - 1, 138, floorTy - 1, 'platform');
  monitors.push(makeMonitor(nextId(), 134 * 16, (floorTy - 1) * 16 - 24, 'speed_shoes'));
  addRingRow(rings, nextId, 144 * 16, (floorTy + 1) * 16, 6);
  springs.push(makeSpring(nextId(), 170 * 16, (floorTy + 3) * 16 - 16, 'red', 'up'));

  // Final alpine sprint
  fillSolidRect(tiles, 176, floorTy, 259, heightTiles - 1, 'ice');
  paintHillSlope(tiles, 186, floorTy, 16, 3);
  badniks.push(makeBadnik(nextId(), 'buzzbomber', 214 * 16, (floorTy - 5) * 16, 72));
  monitors.push(makeMonitor(nextId(), 224 * 16, floorTy * 16 - 24, 'extra_life'));
  addRingRow(rings, nextId, 230 * 16, floorTy * 16 - 20, 6);

  return {
    id: 'ice_cap_1',
    zoneName: 'ICE CAP',
    actNumber: 1,
    theme: 'ice_cap',
    widthTiles,
    heightTiles,
    tiles,
    loops,
    rings,
    monitors,
    springs,
    badniks,
    platforms,
    checkpoints,
    signpost: { x: 248 * 16, y: floorTy * 16, triggered: false, spinTimer: 0, settled: false },
    giantRing: { x: 134 * 16, y: (floorTy - 7) * 16, collected: false, emeraldIndex: 3 },
    boss: null,
    waterLevelY: (floorTy + 1) * 16,
    spawnX: 64,
    spawnY: (floorTy - 4) * 16 - 16,
    timeLimitSec: 599,
    musicTrack: 'ice_cap',
    nextStageId: 'star_light_1',
  };
}

function createStarLightAct1(): SonicStageData {
  const widthTiles = 250;
  const heightTiles = 26;
  const floorTy = 19;
  const tiles = createEmptyGrid(widthTiles, heightTiles);
  let entitySeq = 4000;
  const nextId = () => entitySeq++;

  const rings: RingEntity[] = [];
  const monitors: MonitorEntity[] = [];
  const springs: SpringEntity[] = [];
  const badniks: BadnikEntity[] = [];
  const platforms: MovingPlatformEntity[] = [];
  const checkpoints: CheckpointEntity[] = [];
  const loops: LoopStructure[] = [];

  fillSolidRect(tiles, 0, floorTy, 64, heightTiles - 1);
  tiles[floorTy - 1][14] = { kind: 'boost_right' };
  addRingRow(rings, nextId, 18 * 16, floorTy * 16 - 20, 7);
  monitors.push(makeMonitor(nextId(), 30 * 16, floorTy * 16 - 24, 'shield_lightning'));

  const starLoop: LoopStructure = {
    id: 'sl_loop',
    cx: 48 * 16,
    cy: floorTy * 16 - 78,
    radius: 78,
    floorY: floorTy * 16,
  };
  loops.push(starLoop);
  addRingArc(rings, nextId, starLoop.cx, starLoop.cy, starLoop.radius - 18, 200, 340, 5);

  // Skyline bridge + moving lifts
  platforms.push(
    {
      id: nextId(),
      x: 68 * 16,
      y: (floorTy - 2) * 16,
      width: 52,
      height: 12,
      originX: 68 * 16,
      originY: (floorTy - 2) * 16,
      axis: 'x',
      amplitude: 48,
      speed: 0.04,
      phase: 0,
      prevX: 68 * 16,
      prevY: (floorTy - 2) * 16,
    },
    {
      id: nextId(),
      x: 82 * 16,
      y: (floorTy - 4) * 16,
      width: 52,
      height: 12,
      originX: 82 * 16,
      originY: (floorTy - 4) * 16,
      axis: 'y',
      amplitude: 34,
      speed: 0.045,
      phase: 1.4,
      prevX: 82 * 16,
      prevY: (floorTy - 4) * 16,
    }
  );
  addRingRow(rings, nextId, 72 * 16, (floorTy - 5) * 16, 5);

  fillSolidRect(tiles, 92, floorTy, 160, heightTiles - 1);
  checkpoints.push({ id: nextId(), x: 96 * 16, y: floorTy * 16, activated: false, spinTimer: 0 });
  badniks.push(makeBadnik(nextId(), 'orbinaut', 108 * 16, (floorTy - 4) * 16, 64));
  tiles[floorTy - 1][120] = { kind: 'boost_right' };
  paintHillSlope(tiles, 126, floorTy, 18, 3.5);
  monitors.push(makeMonitor(nextId(), 150 * 16, floorTy * 16 - 24, 'rings_10'));

  // Final Boss Platform
  fillSolidRect(tiles, 161, floorTy, 249, heightTiles - 1);
  monitors.push(makeMonitor(nextId(), 172 * 16, floorTy * 16 - 24, 'shield_flame'));
  addRingRow(rings, nextId, 178 * 16, floorTy * 16 - 20, 6);
  fillSolidRect(tiles, 198, floorTy - 4, 204, floorTy - 4, 'platform');
  fillSolidRect(tiles, 224, floorTy - 4, 230, floorTy - 4, 'platform');

  return {
    id: 'star_light_1',
    zoneName: 'STAR LIGHT',
    actNumber: 1,
    theme: 'star_light',
    widthTiles,
    heightTiles,
    tiles,
    loops,
    rings,
    monitors,
    springs,
    badniks,
    platforms,
    checkpoints,
    signpost: null,
    giantRing: { x: 135 * 16, y: (floorTy - 8) * 16, collected: false, emeraldIndex: 4 },
    boss: {
      active: false,
      defeated: false,
      arenaMinX: 194 * 16,
      arenaMaxX: 236 * 16,
      x: 218 * 16,
      y: (floorTy - 7) * 16,
      vx: -1.8,
      vy: 0,
      hp: 10,
      maxHp: 10,
      hitFlash: 0,
      invulnTimer: 0,
      phaseTimer: 0,
      kind: 'laser_egg',
      ballAngle: 0,
      ballLength: 0,
      explodeTimer: 0,
    },
    waterLevelY: null,
    spawnX: 64,
    spawnY: floorTy * 16 - 16,
    timeLimitSec: 599,
    musicTrack: 'star_light',
    nextStageId: null,
  };
}

export function createSonicStage(stageId: string): SonicStageData {
  switch (stageId) {
    case 'green_hill_2':
      return createGreenHillAct2();
    case 'marble_1':
      return createMarbleAct1();
    case 'ice_cap_1':
      return createIceCapAct1();
    case 'star_light_1':
      return createStarLightAct1();
    case 'green_hill_1':
    default:
      return createGreenHillAct1();
  }
}
