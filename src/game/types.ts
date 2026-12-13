/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CharacterId = 'sonic' | 'tails' | 'knuckles';

export type ZoneTheme = 'green_hill' | 'marble' | 'ice_cap' | 'star_light';

export type ShieldType = 'none' | 'classic' | 'flame' | 'bubble' | 'lightning';

export type PlayerActionState =
  | 'idle'
  | 'waiting'
  | 'walk'
  | 'run'
  | 'peelout'
  | 'roll'
  | 'spindash'
  | 'jump'
  | 'skid'
  | 'hurt'
  | 'dead'
  | 'victory'
  | 'fly'
  | 'glide'
  | 'climb'
  | 'spring';

export type GameScreenState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'ACT_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY_ALL';

export type GameDifficulty = 'classic' | 'assisted';

export type TileKind =
  | 'empty'
  | 'solid'
  | 'slope'
  | 'platform'
  | 'spikes_up'
  | 'spikes_down'
  | 'collapse'
  | 'bridge'
  | 'lava'
  | 'ice'
  | 'boost_right'
  | 'boost_left';

export interface TerrainTile {
  kind: TileKind;
  /** 16 column heights (0..16 from tile bottom) for slope/ramp tiles */
  heights?: number[];
  /** Surface angle in radians (0 = flat, negative = uphill right, positive = downhill right) */
  angle?: number;
  /** Collision layer for loop entry/exit separation */
  layer?: 'both' | 'A' | 'B';
  /** Collapse timer when player steps on collapsing ledge */
  collapseTimer?: number;
  collapsed?: boolean;
  /** Decorative grass/top lip */
  topDecor?: boolean;
}

export interface LoopStructure {
  id: string;
  /** Center X in pixels */
  cx: number;
  /** Center Y in pixels */
  cy: number;
  /** Inner track radius in pixels (e.g., 72px or 80px) */
  radius: number;
  /** Entry floor Y */
  floorY: number;
}

export interface RingEntity {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface ScatteredRing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  pickupDelay: number;
}

export type MonitorContent =
  | 'rings_10'
  | 'shield_classic'
  | 'shield_flame'
  | 'shield_bubble'
  | 'shield_lightning'
  | 'speed_shoes'
  | 'invincibility'
  | 'extra_life'
  | 'eggman';

export interface MonitorEntity {
  id: number;
  x: number;
  y: number;
  content: MonitorContent;
  broken: boolean;
  breakTimer: number;
}

export type SpringDirection = 'up' | 'right' | 'left' | 'diag_up_right';

export interface SpringEntity {
  id: number;
  x: number;
  y: number;
  color: 'red' | 'yellow';
  dir: SpringDirection;
  power: number;
  bounceTimer: number;
}

export type BadnikKind =
  | 'motobug'
  | 'buzzbomber'
  | 'chopper'
  | 'crabmeat'
  | 'orbinaut'
  | 'caterkiller';

export interface BadnikEntity {
  id: number;
  kind: BadnikKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  startX: number;
  startY: number;
  patrolRange: number;
  facing: 'left' | 'right';
  alive: boolean;
  timer: number;
  shootCooldown: number;
  /** For Chopper jump origin or Buzz Bomber hover */
  phase: number;
}

export interface ProjectileEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  fromPlayer?: boolean;
}

export interface MovingPlatformEntity {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  axis: 'x' | 'y';
  amplitude: number;
  speed: number;
  phase: number;
  prevX: number;
  prevY: number;
  crusher?: boolean;
  accentColor?: string;
}

export interface CheckpointEntity {
  id: number;
  x: number;
  y: number;
  activated: boolean;
  spinTimer: number;
}

export interface GoalSignpost {
  x: number;
  y: number;
  triggered: boolean;
  spinTimer: number;
  settled: boolean;
}

export interface GiantRingEntity {
  x: number;
  y: number;
  collected: boolean;
  emeraldIndex: number;
}

export interface BossArena {
  active: boolean;
  defeated: boolean;
  arenaMinX: number;
  arenaMaxX: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  invulnTimer: number;
  phaseTimer: number;
  kind: 'wrecking_ball' | 'flame_hover' | 'laser_egg';
  ballAngle: number;
  ballLength: number;
  explodeTimer: number;
}

export interface RescuedAnimal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'flicky' | 'ricky' | 'pocky';
  life: number;
}

export interface SonicStageData {
  id: string;
  zoneName: string;
  actNumber: 1 | 2 | 3;
  theme: ZoneTheme;
  widthTiles: number;
  heightTiles: number;
  tiles: TerrainTile[][];
  loops: LoopStructure[];
  rings: RingEntity[];
  monitors: MonitorEntity[];
  springs: SpringEntity[];
  badniks: BadnikEntity[];
  platforms: MovingPlatformEntity[];
  checkpoints: CheckpointEntity[];
  signpost: GoalSignpost | null;
  giantRing: GiantRingEntity | null;
  boss: BossArena | null;
  waterLevelY: number | null;
  spawnX: number;
  spawnY: number;
  timeLimitSec: number;
  musicTrack: string;
  nextStageId: string | null;
}

export interface GamepadControls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  special: boolean; // Super Sonic / Drop Dash / Spin Dash shortcut
  pause: boolean;
}

export interface ActClearBreakdown {
  zoneName: string;
  actNumber: number;
  timeSec: number;
  rings: number;
  timeBonus: number;
  ringBonus: number;
  perfectBonus: number;
  totalAdded: number;
  emeraldEarned: boolean;
}

export interface GameStats {
  score: number;
  highScore: number;
  rings: number;
  lives: number;
  timeSec: number;
  zoneName: string;
  actNumber: number;
  stageId: string;
  theme: ZoneTheme;
  character: CharacterId;
  shield: ShieldType;
  isSuper: boolean;
  emeralds: number;
  speedShoesSec: number;
  invincibleSec: number;
  airSec: number | null;
  bossHp: number | null;
  bossMaxHp: number | null;
  difficulty: GameDifficulty;
  speedPx: number;
  activePatchVersion?: string | null;
  activePatchTitle?: string | null;
  activePatchNotes?: string | null;
  hudAccent?: string | null;
  motd?: string | null;
  appliedSystemUpdateId?: string;
}

export interface LivePhysicsPatch {
  topSpeed?: number;
  gravity?: number;
  jumpForce?: number;
  spinDashBoost?: number;
  acceleration?: number;
  friction?: number;
}

export interface LiveGameplayPatch {
  startingLives?: number;
  enemyScore?: number;
  ringValue?: number;
  motd?: string;
}

export interface LiveVisualPatch {
  updateTitle?: string;
  updateCode?: string;
  skyTop?: string;
  skyBottom?: string;
  hudAccent?: string;
  particleScale?: number;
  particleColor?: string;
  ringParticleColor?: string;
  renderScale?: number;
  afterimages?: boolean;
  enhancedGraphics?: boolean;
  bannerSvgPath?: string;
  backgroundImagePath?: string;
  playerSpritePath?: string;
}

export interface LiveStageOverride {
  stageId: string;
  timeLimitSec?: number;
  waterLevelY?: number | null;
  extraRings?: Array<{ x: number; y: number }>;
  extraMonitors?: Array<{ x: number; y: number; content: MonitorContent }>;
  extraSprings?: Array<{ x: number; y: number; color: 'red' | 'yellow'; dir: SpringDirection }>;
  extraBadniks?: Array<{ kind: BadnikKind; x: number; y: number; patrolRange: number }>;
  extraPlatforms?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    axis?: 'x' | 'y';
    amplitude?: number;
    speed?: number;
    color?: string;
  }>;
}

export interface LivePatchData {
  renderScale?: number;
  physics?: LivePhysicsPatch;
  gameplay?: LiveGameplayPatch;
  visuals?: LiveVisualPatch;
  stageOverrides?: LiveStageOverride[];
}

export interface GeneratedFileItem {
  path: string;
  content: string;
  contentType?: string;
  encoding?: string;
}

export interface GeneratedUpdatePayload {
  version: string;
  notes: string;
  patchData: LivePatchData;
  files: GeneratedFileItem[];
}

export interface FirestoreUpdateFile {
  path: string;
  mimeType: string;
  base64: string;
  sizeBytes?: number;
  subcollectionDocId?: string;
}

export interface GameUpdateManifest {
  version: string;
  notes: string;
  promptSummary?: string;
  patchData: LivePatchData;
  files: FirestoreUpdateFile[];
  filesStorageMode?: 'document' | 'subcollection';
  filesSourceDocId?: string;
  authorUid: string;
}


