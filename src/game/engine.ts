/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AchievementManager } from './achievements.ts';
import { SoundEngine, SonicMusicTrack } from './audio.ts';
import { CameraSystem } from './camera.ts';
import { createSonicStage } from './levels.ts';
import {
  createEmptyAssetBundle,
  hydrateManifestAssets,
  LiveAssetBundle,
} from './liveAssets.ts';
import { ParticleSystem } from './particles.ts';
import { getTopScore, updateTopScore } from './scoreboard.ts';
import { SonicRenderer } from './sprites.ts';
import {
  ActClearBreakdown,
  CharacterId,
  GameDifficulty,
  GamepadControls,
  GameScreenState,
  GameStats,
  GameUpdateManifest,
  LivePatchData,
  LoopStructure,
  MonitorContent,
  PlayerActionState,
  ProjectileEntity,
  RescuedAnimal,
  ScatteredRing,
  ShieldType,
  SonicStageData,
} from './types.ts';

// Authentic Sega Genesis Sonic Physics Constants (px/frame @ 60fps)
const ACC = 0.046875;
const DEC = 0.5;
const FRC = 0.046875;
const ICE_FRC = 0.013;
const TOP_SPEED = 6.2;
const AIR_ACC = 0.09375;
const GRAVITY = 0.21875;
const JUMP_FORCE = -6.6;
const ROLL_FRC = 0.0234375;
const ROLL_DEC = 0.125;
const SLOPE_FACTOR = 0.125;
const SLOPE_ROLL_UP = 0.078125;
const SLOPE_ROLL_DOWN = 0.3125;

export class SonicGameEngine {
  public viewWidth: number = 400;
  public viewHeight: number = 224;

  public stage!: SonicStageData;
  public screenState: GameScreenState = 'TITLE_MENU';
  public character: CharacterId = 'sonic';
  public difficulty: GameDifficulty = 'classic';

  public camera: CameraSystem = new CameraSystem({
    viewportWidth: 400,
    viewportHeight: 224,
  });
  public particles: ParticleSystem = new ParticleSystem();
  public renderer: SonicRenderer = new SonicRenderer();
  public sound: SoundEngine = new SoundEngine();
  public achievements: AchievementManager = new AchievementManager();

  // Player Physics State
  public px: number = 64;
  public py: number = 200;
  public vx: number = 0;
  public vy: number = 0;
  public gsp: number = 0;
  public grounded: boolean = false;
  public groundAngle: number = 0;
  public facing: 'left' | 'right' = 'right';
  public actionState: PlayerActionState = 'idle';

  // Rolling & Spin Dash
  public isRolling: boolean = false;
  public isSpinDashing: boolean = false;
  public spinDashRev: number = 0;
  private prevJumpPressed: boolean = false;
  private prevSpecialPressed: boolean = false;
  private prevPausePressed: boolean = false;

  // Character specials (Tails flight / Knuckles glide / Sonic Drop Dash)
  public flyFuel: number = 0;
  public isGliding: boolean = false;
  public dropDashCharged: boolean = false;

  // Elemental shield mid-air abilities
  public shieldAbilityUsed: boolean = false;
  public fireDashFrames: number = 0;
  public bubbleDropActive: boolean = false;
  public lightningJumpFlashFrames: number = 0;

  // 360-degree Loop Track Attachment
  public activeLoop: LoopStructure | null = null;
  public loopTheta: number = 0; // radians around circle (PI/2 = bottom)
  public loopDirection: 1 | -1 = 1; // 1 = counter-clockwise (enter left -> go right -> up), -1 = clockwise
  private loopCooldown: number = 0;

  // Powerups, Rings, Stats
  public score: number = 0;
  public highScore: number = getTopScore();
  public rings: number = 0;
  public lives: number = 3;
  public emeralds: number = 0;
  public shield: ShieldType = 'none';
  public isSuper: boolean = false;
  public invulnFrames: number = 0;
  public invincibleFrames: number = 0;
  public speedShoesFrames: number = 0;
  public airFrames: number = 1080; // 18 seconds underwater
  public isUnderwater: boolean = false;
  public timeFrames: number = 0;

  // Checkpoints & Respawn
  public respawnX: number = 64;
  public respawnY: number = 200;
  public checkpointTimeFrames: number = 0;

  // Dynamic Entities
  public scatteredRings: ScatteredRing[] = [];
  public projectiles: ProjectileEntity[] = [];
  public rescuedAnimals: RescuedAnimal[] = [];
  public tick: number = 0;
  private idleFrames: number = 0;
  private bossLockActive: boolean = false;
  private actClearCountdown: number = 0;
  public lastActBreakdown: ActClearBreakdown | null = null;
  private dropSoundCooldown: number = 0;

  // Live Hot-Patch State from Firebase Firestore
  public readonly appliedSystemUpdateId: string = 'STS.C.C.2143.7EA';
  public enhancedGraphics: boolean = true;
  public activeUpdateManifest: GameUpdateManifest | null = null;
  public liveAssets: LiveAssetBundle = createEmptyAssetBundle();
  private appliedStagePatchVersion: string | null = null;
  private assetHydrationSeq: number = 0;
  private updateNoticeFrames: number = 0;
  private lastBannerVersion: string | null = null;
  private zoneTitleCardFrames: number = 0;
  private readonly zoneTitleCardDuration: number = 140;
  private airComboCount: number = 0;
  private afterimages: Array<{
    x: number;
    y: number;
    facing: 'left' | 'right';
    state: PlayerActionState;
    angle: number;
    alpha: number;
    tint: string;
  }> = [];

  // Callbacks to React UI
  public onStatsUpdate?: (stats: GameStats) => void;
  public onScreenChange?: (state: GameScreenState, breakdown?: ActClearBreakdown | null) => void;

  constructor() {
    this.loadStage('green_hill_1', false);
  }

  public getLiveContextSnapshot() {
    const physics = this.activeUpdateManifest?.patchData?.physics;
    const gameplay = this.activeUpdateManifest?.patchData?.gameplay;
    return {
      activeVersion: this.activeUpdateManifest?.version ?? '1.0.0',
      screenState: this.screenState,
      character: this.character,
      difficulty: this.difficulty,
      stage: {
        id: this.stage.id,
        zoneName: this.stage.zoneName,
        actNumber: this.stage.actNumber,
        theme: this.stage.theme,
        widthTiles: this.stage.widthTiles,
        waterLevelY: this.stage.waterLevelY,
        timeLimitSec: this.stage.timeLimitSec,
        ringsTotal: this.stage.rings.length,
        monitorsTotal: this.stage.monitors.length,
        badniksAlive: this.stage.badniks.filter(b => b.alive).length,
      },
      physics: {
        topSpeed: physics?.topSpeed ?? TOP_SPEED,
        gravity: physics?.gravity ?? GRAVITY,
        jumpForce: physics?.jumpForce ?? JUMP_FORCE,
        spinDashBoost: physics?.spinDashBoost ?? 8.0,
        acceleration: physics?.acceleration ?? ACC,
        friction: physics?.friction ?? FRC,
      },
      gameplay: {
        startingLives: gameplay?.startingLives ?? 3,
        enemyScore: gameplay?.enemyScore ?? 100,
        ringValue: gameplay?.ringValue ?? 1,
        motd: gameplay?.motd ?? '',
      },
      visuals: {
        renderScale:
          this.activeUpdateManifest?.patchData?.visuals?.renderScale ??
          this.activeUpdateManifest?.patchData?.renderScale ??
          1,
      },
    };
  }

  public applyLiveUpdate(manifest: GameUpdateManifest | null) {
    this.activeUpdateManifest = manifest;
    this.appliedStagePatchVersion = null;
    const seq = ++this.assetHydrationSeq;

    if (manifest) {
      if (this.lastBannerVersion !== manifest.version) {
        this.lastBannerVersion = manifest.version;
        this.updateNoticeFrames = 360; // 6 seconds prominent canvas banner
      }
      this.applyStageOverridesToCurrentStage(manifest.patchData);
      if (
        manifest.patchData.gameplay?.startingLives &&
        this.screenState === 'TITLE_MENU'
      ) {
        this.lives = manifest.patchData.gameplay.startingLives;
      }

      void hydrateManifestAssets(manifest.files || [], manifest.patchData.visuals).then(bundle => {
        if (seq !== this.assetHydrationSeq) {
          bundle.dispose();
          return;
        }
        const prevBundle = this.liveAssets;
        this.liveAssets = bundle;
        this.renderer.setLiveAssets(bundle);
        this.sound.setLiveAudioAssets(bundle.audiosByPath);
        prevBundle.dispose();
      });
    } else {
      this.lastBannerVersion = null;
      this.updateNoticeFrames = 0;
      const prevBundle = this.liveAssets;
      this.liveAssets = createEmptyAssetBundle();
      this.renderer.setLiveAssets(null);
      this.sound.setLiveAudioAssets(new Map());
      prevBundle.dispose();
    }

    this.emitStats();
  }

  private applyStageOverridesToCurrentStage(patch: LivePatchData) {
    if (!this.stage) return;
    const ver = this.activeUpdateManifest?.version ?? 'live';
    if (this.appliedStagePatchVersion === `${this.stage.id}_${ver}`) return;
    this.appliedStagePatchVersion = `${this.stage.id}_${ver}`;

    // Remove previously injected live-override entities (id >= 90000) before applying new patch
    this.stage.rings = this.stage.rings.filter(r => r.id < 90000);
    this.stage.monitors = this.stage.monitors.filter(m => m.id < 90000);
    this.stage.springs = this.stage.springs.filter(sp => sp.id < 90000);
    this.stage.badniks = this.stage.badniks.filter(b => b.id < 90000);
    this.stage.platforms = this.stage.platforms.filter(p => p.id < 90000);

    if (!patch.stageOverrides) return;
    const override = patch.stageOverrides.find(s => s.stageId === this.stage.id);
    if (!override) return;

    if (typeof override.timeLimitSec === 'number') {
      this.stage.timeLimitSec = Math.max(60, Math.min(999, override.timeLimitSec));
    }
    if (override.waterLevelY !== undefined) {
      this.stage.waterLevelY = override.waterLevelY;
    }

    let nextId = 90000;
    if (Array.isArray(override.extraRings)) {
      for (const r of override.extraRings.slice(0, 40)) {
        this.stage.rings.push({ id: nextId++, x: r.x, y: r.y, collected: false });
      }
    }
    if (Array.isArray(override.extraMonitors)) {
      for (const m of override.extraMonitors.slice(0, 12)) {
        this.stage.monitors.push({
          id: nextId++,
          x: m.x,
          y: m.y,
          content: m.content,
          broken: false,
          breakTimer: 0,
        });
      }
    }
    if (Array.isArray(override.extraSprings)) {
      for (const sp of override.extraSprings.slice(0, 12)) {
        this.stage.springs.push({
          id: nextId++,
          x: sp.x,
          y: sp.y,
          color: sp.color === 'yellow' ? 'yellow' : 'red',
          dir: sp.dir || 'up',
          power: sp.color === 'yellow' ? 8.2 : 11.2,
          bounceTimer: 0,
        });
      }
    }
    if (Array.isArray(override.extraBadniks)) {
      for (const b of override.extraBadniks.slice(0, 12)) {
        this.stage.badniks.push({
          id: nextId++,
          kind: b.kind || 'motobug',
          x: b.x,
          y: b.y,
          vx: b.kind === 'chopper' ? 0 : -0.9,
          vy: 0,
          width: 22,
          height: 20,
          startX: b.x,
          startY: b.y,
          patrolRange: b.patrolRange || 56,
          facing: 'left',
          alive: true,
          timer: 0,
          shootCooldown: 90,
          phase: 0,
        });
      }
    }
    if (Array.isArray(override.extraPlatforms)) {
      for (const pl of override.extraPlatforms.slice(0, 10)) {
        this.stage.platforms.push({
          id: nextId++,
          x: pl.x,
          y: pl.y,
          width: Math.max(24, Math.min(180, pl.width || 64)),
          height: Math.max(8, Math.min(32, pl.height || 12)),
          originX: pl.x,
          originY: pl.y,
          axis: pl.axis === 'x' ? 'x' : 'y',
          amplitude: Math.max(0, Math.min(80, pl.amplitude ?? 0)),
          speed: Math.max(0.005, Math.min(0.2, pl.speed ?? 0.04)),
          phase: 0,
          prevX: pl.x,
          prevY: pl.y,
          accentColor: typeof pl.color === 'string' ? pl.color : '#fb923c',
        });
      }
    }
  }

  public setViewportSize(width: number, height: number) {
    this.viewWidth = width;
    this.viewHeight = height;
    this.camera.setViewport(width, height);
  }

  public setEnhancedGraphics(enabled: boolean) {
    this.enhancedGraphics = enabled;
    if (!enabled) {
      this.afterimages = [];
    }
  }

  public startNewGame(stageId: string, character: CharacterId, difficulty: GameDifficulty) {
    this.character = character;
    this.difficulty = difficulty;
    this.score = 0;
    this.rings = 0;
    const patchedLives = this.activeUpdateManifest?.patchData?.gameplay?.startingLives;
    this.lives = patchedLives ?? (difficulty === 'assisted' ? 5 : 3);
    this.emeralds = 0;
    this.isSuper = false;
    this.shield = 'none';
    this.lastActBreakdown = null;
    this.loadStage(stageId, true);
    this.screenState = 'PLAYING';
    this.sound.setPaused(false);
    this.onScreenChange?.('PLAYING', null);
  }

  public loadStage(stageId: string, playMusic: boolean = true) {
    this.stage = createSonicStage(stageId);
    this.appliedStagePatchVersion = null;
    if (this.activeUpdateManifest?.patchData) {
      this.applyStageOverridesToCurrentStage(this.activeUpdateManifest.patchData);
    }
    this.respawnX = this.stage.spawnX;
    this.respawnY = this.stage.spawnY;
    this.checkpointTimeFrames = 0;
    this.resetPlayerToCheckpoint(true);
    if (playMusic) {
      this.zoneTitleCardFrames = this.zoneTitleCardDuration;
      this.sound.playMusic(this.stage.musicTrack as SonicMusicTrack, true);
    }
    this.emitStats();
  }

  private resetPlayerToCheckpoint(resetTime: boolean) {
    this.px = this.respawnX;
    this.py = this.respawnY;
    this.vx = 0;
    this.vy = 0;
    this.gsp = 0;
    this.grounded = false;
    this.groundAngle = 0;
    this.facing = 'right';
    this.actionState = 'idle';
    this.isRolling = false;
    this.isSpinDashing = false;
    this.spinDashRev = 0;
    this.activeLoop = null;
    this.loopCooldown = 0;
    this.invulnFrames = 0;
    this.invincibleFrames = 0;
    this.speedShoesFrames = 0;
    this.isSuper = false;
    this.shield = 'none';
    this.shieldAbilityUsed = false;
    this.fireDashFrames = 0;
    this.bubbleDropActive = false;
    this.lightningJumpFlashFrames = 0;
    this.rings = 0;
    this.airFrames = 1080;
    this.isUnderwater = false;
    this.bossLockActive = false;
    this.scatteredRings = [];
    this.projectiles = [];
    this.rescuedAnimals = [];
    this.afterimages = [];
    this.airComboCount = 0;
    this.particles.clear();
    if (resetTime) {
      this.timeFrames = this.checkpointTimeFrames;
    }
    this.camera.centerOn(
      this.px,
      this.py,
      this.stage.widthTiles * 16,
      this.stage.heightTiles * 16
    );
  }

  public togglePause() {
    if (this.screenState === 'PLAYING') {
      this.screenState = 'PAUSED';
      this.sound.setPaused(true);
      this.onScreenChange?.('PAUSED');
    } else if (this.screenState === 'PAUSED') {
      this.screenState = 'PLAYING';
      this.sound.setPaused(false);
      this.onScreenChange?.('PLAYING');
    }
  }

  public advanceAfterActClear() {
    if (this.stage.nextStageId) {
      this.rings = 0;
      this.shield = this.shield === 'none' ? 'none' : this.shield;
      this.isSuper = false;
      this.loadStage(this.stage.nextStageId, true);
      this.screenState = 'PLAYING';
      this.onScreenChange?.('PLAYING', null);
    } else {
      this.screenState = 'VICTORY_ALL';
      this.sound.playMusic('credits', true);
      this.onScreenChange?.('VICTORY_ALL', this.lastActBreakdown);
    }
  }

  public update(controls: GamepadControls) {
    this.tick++;
    if (this.updateNoticeFrames > 0) {
      this.updateNoticeFrames--;
    }

    // Handle Pause Toggle Edge
    if (controls.pause && !this.prevPausePressed) {
      if (this.screenState === 'PLAYING' || this.screenState === 'PAUSED') {
        this.togglePause();
      }
    }
    this.prevPausePressed = controls.pause;

    if (this.screenState === 'TITLE_MENU') {
      // Gentle camera pan preview on Title Screen
      this.camera.snapTo(
        (Math.sin(this.tick * 0.004) + 1) * 180,
        this.stage.spawnY - 120,
        this.stage.widthTiles * 16,
        this.stage.heightTiles * 16
      );
      return;
    }

    if (this.screenState !== 'PLAYING') {
      if (this.screenState === 'ACT_CLEAR' && this.actClearCountdown > 0) {
        this.actClearCountdown--;
      }
      return;
    }

    this.timeFrames++;
    if (this.loopCooldown > 0) this.loopCooldown--;
    if (this.invulnFrames > 0) this.invulnFrames--;
    if (this.dropSoundCooldown > 0) this.dropSoundCooldown--;
    if (this.lightningJumpFlashFrames > 0) this.lightningJumpFlashFrames--;
    if (this.zoneTitleCardFrames > 0) this.zoneTitleCardFrames--;

    // Fade & sample high-speed motion afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].alpha -= 0.055;
      if (this.afterimages[i].alpha <= 0.03) {
        this.afterimages.splice(i, 1);
      }
    }
    const allowGhosts =
      this.enhancedGraphics &&
      this.activeUpdateManifest?.patchData?.visuals?.afterimages !== false;
    if (
      allowGhosts &&
      this.actionState !== 'dead' &&
      this.actionState !== 'hurt' &&
      this.tick % 2 === 0 &&
      (Math.hypot(this.vx, this.vy) >= 5.3 ||
        this.isSuper ||
        this.speedShoesFrames > 0 ||
        this.fireDashFrames > 0)
    ) {
      const tint =
        this.fireDashFrames > 0
          ? '#ff8020'
          : this.isSuper
          ? '#fde047'
          : this.character === 'tails'
          ? '#fb923c'
          : this.character === 'knuckles'
          ? '#f87171'
          : '#38bdf8';
      this.afterimages.push({
        x: this.px,
        y: this.py,
        facing: this.facing,
        state: this.actionState,
        angle: this.groundAngle,
        alpha: 0.42,
        tint,
      });
      if (this.afterimages.length > 6) {
        this.afterimages.shift();
      }
    }

    // Timers: Speed Shoes, Invincibility, Super Sonic
    if (this.speedShoesFrames > 0) {
      this.speedShoesFrames--;
      if (this.speedShoesFrames === 0 && !this.isSuper) {
        this.sound.setTempoMultiplier(1.0);
      }
    }

    if (this.invincibleFrames > 0) {
      this.invincibleFrames--;
      if (this.tick % 3 === 0) {
        this.particles.emitInvincibleStar(this.px, this.py, false);
      }
      if (this.invincibleFrames === 0 && !this.isSuper) {
        this.sound.playMusic(this.bossLockActive ? 'boss' : (this.stage.musicTrack as SonicMusicTrack), true);
      }
    }

    if (this.isSuper) {
      if (this.tick % 4 === 0) {
        this.particles.emitInvincibleStar(this.px, this.py, true);
      }
      if (this.tick % 60 === 0) {
        if (this.rings > 0) {
          this.rings--;
        } else {
          this.isSuper = false;
          this.sound.setTempoMultiplier(1.0);
          this.sound.playMusic(this.bossLockActive ? 'boss' : (this.stage.musicTrack as SonicMusicTrack), true);
        }
      }
    }

    // Death animation fall
    if (this.actionState === 'dead') {
      this.vy += GRAVITY;
      this.py += this.vy;
      if (this.py > this.stage.heightTiles * 16 + 80) {
        this.handleLifeLost();
      }
      this.particles.update();
      return;
    }

    // Hurt knockback state
    if (this.actionState === 'hurt') {
      this.vy += GRAVITY * 0.85;
      this.px += this.vx;
      this.py += this.vy;
      if (this.resolveFloorCollision() && this.vy >= 0) {
        this.actionState = 'idle';
        this.vx = 0;
        this.gsp = 0;
      }
    } else if (this.activeLoop) {
      this.updateLoopMovement(controls);
    } else {
      this.updateStandardMovement(controls);
    }

    this.updatePlatforms();
    this.updateStageObjects();
    this.updateBadniks();
    this.updateScatteredRings();
    this.updateProjectiles();
    this.updateRescuedAnimals();
    this.updateBoss();
    this.updateUnderwater();
    this.particles.update();

    // Camera bounds (lock during Boss fight!)
    const camBounds =
      this.bossLockActive && this.stage.boss
        ? { minX: this.stage.boss.arenaMinX, maxX: this.stage.boss.arenaMaxX }
        : undefined;

    this.camera.follow(
      this.px,
      this.py,
      this.vx,
      this.vy,
      this.grounded,
      this.stage.widthTiles * 16,
      this.stage.heightTiles * 16,
      camBounds
    );

    // Bottomless pit check
    if (this.py > this.stage.heightTiles * 16 + 28) {
      this.killPlayer();
    }

    if (this.tick % 3 === 0) {
      this.emitStats();
    }
  }

  private updateStandardMovement(controls: GamepadControls) {
    const jumpJustPressed = controls.jump && !this.prevJumpPressed;
    const specialJustPressed = controls.special && !this.prevSpecialPressed;
    this.prevJumpPressed = controls.jump;
    this.prevSpecialPressed = controls.special;

    // Super Sonic Transform trigger (Special button or Jump while having >= 50 rings & >= 1 emerald)
    if (
      specialJustPressed &&
      !this.isSuper &&
      this.rings >= 50 &&
      this.emeralds >= 1 &&
      !this.grounded
    ) {
      this.activateSuperSonic();
    }

    const physPatch = this.activeUpdateManifest?.patchData?.physics;
    const baseTopSpeed = physPatch?.topSpeed ?? TOP_SPEED;
    const baseAcc = physPatch?.acceleration ?? ACC;
    const baseGravity = physPatch?.gravity ?? GRAVITY;
    const baseJumpForce = physPatch?.jumpForce ?? JUMP_FORCE;
    const baseSpinBoost = physPatch?.spinDashBoost ?? 8.0;
    const baseFrc = physPatch?.friction ?? FRC;

    const mult = this.isSuper ? 1.65 : this.speedShoesFrames > 0 ? 1.55 : 1.0;
    const waterMult = this.isUnderwater ? 0.58 : 1.0;
    const maxTop = baseTopSpeed * mult * waterMult;
    const acc = baseAcc * mult * (this.isUnderwater ? 0.65 : 1.0);
    const grav = this.isUnderwater ? baseGravity * 0.35 : baseGravity;

    const visPatch = this.activeUpdateManifest?.patchData?.visuals;
    const dustColor = visPatch?.particleColor ?? '#e8ecf8';
    const particleScale = visPatch?.particleScale ?? 1;

    // Check Spin Dash Charging
    if (this.grounded && this.isSpinDashing) {
      this.spinDashRev = Math.max(0, this.spinDashRev - 0.04);
      if (jumpJustPressed) {
        this.spinDashRev = Math.min(8, this.spinDashRev + 2);
        this.sound.playSpinDashCharge(this.spinDashRev);
        this.particles.emitSpinDashDust(
          this.px,
          this.py + 12,
          this.facing,
          3,
          dustColor,
          particleScale
        );
      }
      if (!controls.down) {
        // Release Spin Dash!
        this.isSpinDashing = false;
        this.isRolling = true;
        const burst = (baseSpinBoost + Math.floor(this.spinDashRev) * 0.5) * (this.isSuper ? 1.25 : 1.0);
        this.gsp = (this.facing === 'right' ? 1 : -1) * burst;
        this.vx = this.gsp;
        this.actionState = 'roll';
        this.sound.playSpinDashRelease();
        this.camera.triggerShake(2.5, 8);
        this.achievements.recordProgress('spindash_pro', 1, 'add');
      }
      return;
    }

    // Start Spin Dash (stationary + down + jump)
    if (this.grounded && controls.down && Math.abs(this.gsp) < 0.8 && jumpJustPressed) {
      this.isSpinDashing = true;
      this.spinDashRev = 2;
      this.actionState = 'spindash';
      this.sound.playSpinDashCharge(2);
      this.particles.emitSpinDashDust(
        this.px,
        this.py + 12,
        this.facing,
        3,
        dustColor,
        particleScale
      );
      return;
    }

    // Check if standing on ice tile
    const standingTile = this.getTileAtWorld(this.px, this.py + 14);
    const activeFriction = standingTile?.kind === 'ice' ? ICE_FRC : baseFrc;

    if (this.grounded) {
      // Slope factor affects ground speed
      const sinA = Math.sin(this.groundAngle);
      if (this.isRolling) {
        const slopeFactor =
          Math.sign(this.gsp) === Math.sign(sinA) ? SLOPE_ROLL_DOWN : SLOPE_ROLL_UP;
        this.gsp += slopeFactor * sinA;
      } else {
        this.gsp += SLOPE_FACTOR * sinA;
      }

      // Rolling initiation when moving fast and pressing Down
      if (!this.isRolling && controls.down && Math.abs(this.gsp) > 1.0) {
        this.isRolling = true;
        this.sound.playJump();
      }

      if (this.isRolling) {
        if (controls.left && this.gsp > 0) this.gsp -= ROLL_DEC;
        else if (controls.right && this.gsp < 0) this.gsp += ROLL_DEC;
        else {
          if (this.gsp > 0) this.gsp = Math.max(0, this.gsp - ROLL_FRC);
          else if (this.gsp < 0) this.gsp = Math.min(0, this.gsp + ROLL_FRC);
        }
        if (Math.abs(this.gsp) < 0.45) {
          this.isRolling = false;
        }
      } else {
        if (controls.left) {
          if (this.gsp > 0) {
            this.gsp -= DEC;
            if (this.gsp <= 0) this.gsp = -0.5;
            if (Math.abs(this.gsp) > 2.8 && this.tick % 8 === 0) {
              this.sound.playSkid();
              this.particles.emitSpinDashDust(this.px, this.py + 12, 'left', 1);
            }
          } else {
            this.gsp = Math.max(-maxTop, this.gsp - acc);
            this.facing = 'left';
          }
        } else if (controls.right) {
          if (this.gsp < 0) {
            this.gsp += DEC;
            if (this.gsp >= 0) this.gsp = 0.5;
            if (Math.abs(this.gsp) > 2.8 && this.tick % 8 === 0) {
              this.sound.playSkid();
              this.particles.emitSpinDashDust(this.px, this.py + 12, 'right', 1);
            }
          } else {
            this.gsp = Math.min(maxTop, this.gsp + acc);
            this.facing = 'right';
          }
        } else {
          // Natural friction
          if (this.gsp > 0) this.gsp = Math.max(0, this.gsp - activeFriction);
          else if (this.gsp < 0) this.gsp = Math.min(0, this.gsp + activeFriction);
        }
      }

      // Project gsp along ground slope angle
      this.vx = this.gsp * Math.cos(this.groundAngle);
      this.vy = this.gsp * Math.sin(this.groundAngle);

      // Jump!
      if (jumpJustPressed && !controls.down) {
        const jForce = (this.isUnderwater ? baseJumpForce * 0.65 : baseJumpForce) * (this.isSuper ? 1.15 : 1.0);
        this.vx -= jForce * Math.sin(this.groundAngle);
        this.vy = jForce * Math.cos(this.groundAngle);
        this.grounded = false;
        this.isRolling = false;
        this.isGliding = false;
        this.flyFuel = 210;
        this.dropDashCharged = false;
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.actionState = 'jump';
        this.sound.playJump();
        this.particles.emitJumpDust(this.px, this.py, dustColor, particleScale);
      }
    } else {
      // Airborne movement
      if (this.fireDashFrames > 0) {
        this.fireDashFrames--;
        this.vy = 0;
        if (this.tick % 2 === 0) {
          this.particles.emitFireTrail(this.px, this.py, particleScale);
        }
      } else {
        if (controls.left) {
          this.vx = Math.max(-maxTop, this.vx - AIR_ACC * mult);
          this.facing = 'left';
        } else if (controls.right) {
          this.vx = Math.min(maxTop, this.vx + AIR_ACC * mult);
          this.facing = 'right';
        }

        // Variable jump height cut
        if (
          !controls.jump &&
          this.vy < -3.8 &&
          this.actionState === 'jump' &&
          !this.bubbleDropActive &&
          this.lightningJumpFlashFrames === 0
        ) {
          this.vy = -3.8;
        }
      }

      // Classic Sonic 3 & Knuckles Elemental Shield Mid-Air Abilities!
      const canUseElementalShield =
        jumpJustPressed &&
        !this.isSuper &&
        !this.shieldAbilityUsed &&
        (this.shield === 'flame' || this.shield === 'bubble' || this.shield === 'lightning') &&
        (this.actionState === 'jump' || this.actionState === 'spring' || this.actionState === 'roll');

      if (canUseElementalShield) {
        this.shieldAbilityUsed = true;
        this.isRolling = false;
        this.dropDashCharged = false;
        this.isGliding = false;
        this.actionState = 'jump';

        if (this.shield === 'flame') {
          const dir = controls.left ? -1 : controls.right ? 1 : this.facing === 'right' ? 1 : -1;
          this.facing = dir >= 0 ? 'right' : 'left';
          this.fireDashFrames = 18;
          this.vx = dir * (this.isUnderwater ? 6.0 : 8.8);
          this.vy = 0;
          this.sound.playFireDash();
          this.camera.triggerShake(2.2, 6);
          this.particles.emitFireBurst(this.px, this.py, dir, particleScale);
        } else if (this.shield === 'bubble') {
          this.bubbleDropActive = true;
          this.vx *= 0.35;
          this.vy = this.isUnderwater ? 5.6 : 8.2;
          this.sound.playBubbleBounce(false);
          this.particles.emitBubbleBurst(this.px, this.py, particleScale);
        } else if (this.shield === 'lightning') {
          this.vy = this.isUnderwater ? -4.6 : -6.4;
          this.lightningJumpFlashFrames = 16;
          this.sound.playLightningJump();
          this.particles.emitLightningSparks(this.px, this.py, particleScale);
        }
      } else if (this.fireDashFrames === 0 && !this.bubbleDropActive) {
        // Character Mid-Air Specials!
        if (this.character === 'tails' && controls.jump && this.flyFuel > 0 && this.vy > -1.2) {
          this.flyFuel--;
          this.vy = Math.max(-2.2, this.vy - 0.35);
          this.actionState = 'fly';
        } else if (this.character === 'knuckles' && controls.jump && this.vy > 0.5) {
          this.isGliding = true;
          this.actionState = 'glide';
          this.vy = Math.min(this.vy, 1.1);
          this.vx = (this.facing === 'right' ? 1 : -1) * Math.max(Math.abs(this.vx), 4.2);
        } else if (this.character === 'sonic' && jumpJustPressed && this.actionState === 'jump') {
          this.dropDashCharged = true;
        }
      }

      if (this.fireDashFrames === 0) {
        // Air drag at peak of jump
        if (this.vy < 0 && this.vy > -4) {
          this.vx *= 0.96875;
        }

        this.vy = Math.min(12, this.vy + grav);
      }
    }

    // Move horizontally & check walls
    this.px += this.vx;
    this.resolveWallCollision();

    // Check 360-degree Loop Entrance!
    if (this.loopCooldown === 0 && this.checkLoopEntry()) {
      return;
    }

    // Move vertically & check floor/ceiling
    this.py += this.vy;
    const hitFloor = this.resolveFloorCollision();

    if (hitFloor && this.bubbleDropActive) {
      // Classic Bubble Bounce slam rebounds high and re-arms mid-air bounce!
      this.bubbleDropActive = false;
      this.grounded = false;
      this.isRolling = false;
      this.actionState = 'jump';
      this.vy = this.isUnderwater ? -5.8 : -7.8;
      this.shieldAbilityUsed = false;
      this.sound.playBubbleBounce(true);
      this.camera.triggerShake(2.0, 6);
      this.particles.emitBubbleBurst(this.px, this.py + 12, particleScale);
    } else if (hitFloor && this.fireDashFrames > 0) {
      // Keep gliding horizontally through the rest of Fireball Dash when skimming a floor
      this.grounded = false;
    } else if (hitFloor) {
      this.shieldAbilityUsed = false;
      this.fireDashFrames = 0;
      this.bubbleDropActive = false;
      if (this.dropDashCharged && controls.jump) {
        // Sonic Mania Drop Dash burst on landing!
        this.dropDashCharged = false;
        this.isRolling = true;
        this.gsp = (this.facing === 'right' ? 1 : -1) * 8.5;
        this.vx = this.gsp;
        this.sound.playSpinDashRelease();
        this.particles.emitSpinDashDust(this.px, this.py + 12, this.facing, 3);
      }
    }

    // Clamp to world boundaries (or Boss Arena!)
    const minX = this.bossLockActive && this.stage.boss ? this.stage.boss.arenaMinX + 12 : 12;
    const maxX =
      this.bossLockActive && this.stage.boss
        ? this.stage.boss.arenaMaxX - 12
        : this.stage.widthTiles * 16 - 12;
    if (this.px < minX) {
      this.px = minX;
      this.vx = Math.max(0, this.vx);
      this.gsp = Math.max(0, this.gsp);
    } else if (this.px > maxX) {
      this.px = maxX;
      this.vx = Math.min(0, this.vx);
      this.gsp = Math.min(0, this.gsp);
    }

    // Update Action State for Animation
    if (!this.grounded) {
      if (this.actionState !== 'fly' && this.actionState !== 'glide' && this.actionState !== 'spring') {
        this.actionState = 'jump';
      }
    } else if (this.isRolling) {
      this.actionState = 'roll';
    } else if (Math.abs(this.gsp) >= 5.4) {
      this.actionState = 'peelout';
    } else if (Math.abs(this.gsp) >= 2.8) {
      this.actionState = 'run';
    } else if (Math.abs(this.gsp) > 0.15) {
      this.actionState = 'walk';
    } else {
      this.idleFrames++;
      this.actionState = this.idleFrames > 140 ? 'waiting' : 'idle';
    }
    if (Math.abs(this.gsp) > 0.2 || !this.grounded) {
      this.idleFrames = 0;
    }
  }

  private checkLoopEntry(): boolean {
    for (const loop of this.stage.loops) {
      const bottomY = loop.cy + loop.radius;
      if (
        Math.abs(this.px - loop.cx) < 18 &&
        Math.abs(this.py + 14 - bottomY) < 22 &&
        Math.abs(this.gsp) >= 3.0 &&
        this.grounded
      ) {
        this.activeLoop = loop;
        this.loopTheta = Math.PI / 2;
        this.loopDirection = this.gsp >= 0 ? -1 : 1; // Going right -> angle decreases from PI/2 -> 0 -> -PI/2 -> -3PI/2
        this.gsp = Math.sign(this.gsp) * Math.max(Math.abs(this.gsp), 6.2);
        return true;
      }
    }
    return false;
  }

  private updateLoopMovement(controls: GamepadControls) {
    const loop = this.activeLoop!;
    const speed = Math.abs(this.gsp);
    // Angular velocity
    const omega = (speed / loop.radius) * this.loopDirection;
    this.loopTheta += omega;

    // Gravity resistance while climbing/upside-down
    const gravPull = 0.085 * Math.cos(this.loopTheta);
    const nextSpeed = Math.max(0, speed - gravPull);

    if (controls.right && this.loopDirection === -1) {
      this.gsp = Math.min(10, nextSpeed + 0.08);
    } else if (controls.left && this.loopDirection === 1) {
      this.gsp = -Math.min(10, nextSpeed + 0.08);
    } else {
      this.gsp = Math.sign(this.gsp) * nextSpeed;
    }

    // Place Sonic on inner rim of loop
    const trackR = loop.radius - 13;
    this.px = loop.cx + Math.cos(this.loopTheta) * trackR;
    this.py = loop.cy + Math.sin(this.loopTheta) * trackR;
    this.groundAngle = this.loopTheta - Math.PI / 2;
    this.actionState = this.isRolling ? 'roll' : 'run';

    // Check if Sonic fell off upside down because speed got too low
    if (Math.sin(this.loopTheta) < -0.4 && Math.abs(this.gsp) < 1.8) {
      this.activeLoop = null;
      this.grounded = false;
      this.vx = this.gsp * 0.5;
      this.vy = 1.5;
      this.loopCooldown = 25;
      return;
    }

    // Completed full 360-degree revolution!
    const delta = Math.abs(this.loopTheta - Math.PI / 2);
    if (delta >= Math.PI * 2 - 0.12) {
      this.activeLoop = null;
      this.loopCooldown = 36;
      this.py = loop.floorY - 14;
      this.groundAngle = 0;
      this.grounded = true;
      this.vx = this.gsp;
      this.vy = 0;
      this.achievements.recordProgress('loop_master', 1, 'max');
    }
  }

  private getTileAtWorld(wx: number, wy: number) {
    const tx = Math.floor(wx / 16);
    const ty = Math.floor(wy / 16);
    if (ty < 0 || ty >= this.stage.heightTiles || tx < 0 || tx >= this.stage.widthTiles) {
      return null;
    }
    return this.stage.tiles[ty][tx];
  }

  private resolveWallCollision() {
    const txLeft = Math.floor((this.px - 10) / 16);
    const txRight = Math.floor((this.px + 10) / 16);
    const tyMid = Math.floor(this.py / 16);

    if (tyMid >= 0 && tyMid < this.stage.heightTiles) {
      const leftTile = this.stage.tiles[tyMid]?.[txLeft];
      if (leftTile && leftTile.kind === 'solid' && !leftTile.collapsed && this.vx < 0) {
        this.px = (txLeft + 1) * 16 + 10;
        this.vx = 0;
        this.gsp = 0;
        this.fireDashFrames = 0;
      }
      const rightTile = this.stage.tiles[tyMid]?.[txRight];
      if (rightTile && rightTile.kind === 'solid' && !rightTile.collapsed && this.vx > 0) {
        this.px = txRight * 16 - 10;
        this.vx = 0;
        this.gsp = 0;
        this.fireDashFrames = 0;
      }
    }
  }

  private resolveFloorCollision(): boolean {
    const footY = this.py + 14;
    const sampleXs = [this.px - 6, this.px, this.px + 6];
    let bestSurfaceY: number | null = null;
    let bestAngle = 0;
    let hitHazard = false;

    for (const sx of sampleXs) {
      const tx = Math.floor(sx / 16);
      const localCol = Math.max(0, Math.min(15, Math.floor(sx - tx * 16)));
      const startTy = Math.max(0, Math.floor((footY - 18) / 16));
      const endTy = Math.min(this.stage.heightTiles - 1, Math.floor((footY + 14) / 16));

      for (let ty = startTy; ty <= endTy; ty++) {
        const tile = this.stage.tiles[ty]?.[tx];
        if (!tile || tile.kind === 'empty' || tile.collapsed) continue;

        if (tile.kind === 'spikes_up' || tile.kind === 'lava') {
          const topY = ty * 16 + 4;
          if (footY >= topY && this.py - 12 <= ty * 16 + 16) {
            if (tile.kind === 'lava' && (this.shield === 'flame' || this.isSuper)) {
              // Flame Shield & Super Sonic walk on lava safely!
              if (bestSurfaceY === null || ty * 16 < bestSurfaceY) {
                bestSurfaceY = ty * 16;
                bestAngle = 0;
              }
            } else {
              hitHazard = true;
            }
          }
          continue;
        }

        if (tile.kind === 'boost_right' || tile.kind === 'boost_left') {
          const boostY = ty * 16 + 10;
          if (footY >= boostY - 6 && footY <= boostY + 10 && this.vy >= -1) {
            this.gsp = tile.kind === 'boost_right' ? 10.5 : -10.5;
            this.vx = this.gsp;
            this.facing = tile.kind === 'boost_right' ? 'right' : 'left';
            this.sound.playSpring();
          }
          continue;
        }

        let surfY: number | null = null;
        let angle = 0;

        if (tile.kind === 'solid' || tile.kind === 'ice' || tile.kind === 'collapse') {
          surfY = ty * 16;
          if (tile.kind === 'collapse' && this.vy >= 0 && footY >= surfY - 4) {
            if (!tile.collapseTimer) tile.collapseTimer = 22;
          }
        } else if (tile.kind === 'platform' || tile.kind === 'bridge') {
          if (this.vy >= 0 && footY - this.vy <= ty * 16 + 7) {
            surfY = ty * 16;
          }
        } else if (tile.kind === 'slope' && tile.heights) {
          const colH = tile.heights[localCol] ?? 0;
          if (colH > 0) {
            surfY = ty * 16 + (16 - colH);
            angle = tile.angle ?? 0;
          }
        }

        if (surfY !== null && footY >= surfY - 4 && this.vy >= -0.8) {
          if (bestSurfaceY === null || surfY < bestSurfaceY) {
            bestSurfaceY = surfY;
            bestAngle = angle;
          }
        }
      }
    }

    // Moving Platforms collision
    for (const plat of this.stage.platforms) {
      if (
        this.px + 8 > plat.x &&
        this.px - 8 < plat.x + plat.width &&
        this.vy >= 0 &&
        footY >= plat.y - 3 &&
        footY - this.vy <= plat.y + 10
      ) {
        if (bestSurfaceY === null || plat.y < bestSurfaceY) {
          bestSurfaceY = plat.y;
          bestAngle = 0;
          this.px += plat.x - plat.prevX;
        }
      }
      // Crusher damage from underneath
      if (
        plat.crusher &&
        this.px + 8 > plat.x &&
        this.px - 8 < plat.x + plat.width &&
        this.py - 12 < plat.y + plat.height &&
        this.py + 12 > plat.y + plat.height - 4 &&
        plat.y > plat.prevY
      ) {
        hitHazard = true;
      }
    }

    // High-speed Hydroplaning / Water Skimming across water surface!
    if (
      this.stage.waterLevelY !== null &&
      footY >= this.stage.waterLevelY - 2 &&
      this.py <= this.stage.waterLevelY + 6 &&
      (Math.abs(this.vx) >= 5.8 || this.isSuper) &&
      (this.vy >= 0 || this.grounded)
    ) {
      if (bestSurfaceY === null || this.stage.waterLevelY < bestSurfaceY) {
        bestSurfaceY = this.stage.waterLevelY;
        bestAngle = 0;
        if (this.tick % 4 === 0) {
          this.particles.emitWaterSplash(this.px, this.stage.waterLevelY);
        }
      }
    }

    if (hitHazard) {
      this.damagePlayer();
      return false;
    }

    if (bestSurfaceY !== null && (this.vy >= 0 || this.grounded)) {
      const wasAirborne = !this.grounded;
      this.py = bestSurfaceY - 14;
      this.grounded = true;
      this.groundAngle = bestAngle;
      if (wasAirborne) {
        this.gsp = this.vx * Math.cos(bestAngle) + this.vy * Math.sin(bestAngle);
        this.actionState = Math.abs(this.gsp) > 0.4 ? 'run' : 'idle';
        this.isGliding = false;
        this.airComboCount = 0;
      }
      this.vy = 0;
      return true;
    }

    // Check if Sonic walked off a ledge
    if (this.grounded) {
      this.grounded = false;
      this.groundAngle = 0;
    }
    return false;
  }

  private updatePlatforms() {
    for (const plat of this.stage.platforms) {
      plat.prevX = plat.x;
      plat.prevY = plat.y;
      plat.phase += plat.speed;
      if (plat.axis === 'x') {
        plat.x = plat.originX + Math.sin(plat.phase) * plat.amplitude;
      } else {
        plat.y = plat.originY + Math.sin(plat.phase) * plat.amplitude;
      }
    }

    // Update collapsing cliff tiles
    for (let ty = 0; ty < this.stage.heightTiles; ty++) {
      for (let tx = 0; tx < this.stage.widthTiles; tx++) {
        const tile = this.stage.tiles[ty][tx];
        if (tile.kind === 'collapse' && tile.collapseTimer && tile.collapseTimer > 0) {
          tile.collapseTimer--;
          if (tile.collapseTimer === 0) {
            tile.collapsed = true;
            this.particles.emitDebris(tx * 16 + 8, ty * 16 + 8, '#a84808');
          }
        }
      }
    }
  }

  private updateStageObjects() {
    // Rings collection (magnetic pull with Lightning Shield!)
    for (const r of this.stage.rings) {
      if (r.collected) continue;
      const dx = this.px - r.x;
      const dy = this.py - r.y;
      const distSq = dx * dx + dy * dy;

      if (this.shield === 'lightning' && distSq < 84 * 84) {
        const d = Math.max(1, Math.sqrt(distSq));
        r.x += (dx / d) * 4.5;
        r.y += (dy / d) * 4.5;
      }

      if (distSq < 20 * 20) {
        r.collected = true;
        this.collectRing();
        const vis = this.activeUpdateManifest?.patchData?.visuals;
        this.particles.emitRingSparkle(
          r.x,
          r.y,
          vis?.ringParticleColor || '#fff468',
          vis?.particleScale ?? 1
        );
      }
    }

    // Monitors
    for (const m of this.stage.monitors) {
      if (m.broken) continue;
      const mx = m.x + 12;
      const my = m.y + 12;
      if (Math.abs(this.px - mx) < 20 && Math.abs(this.py - my) < 22) {
        const isAttacking =
          this.actionState === 'jump' ||
          this.actionState === 'roll' ||
          this.actionState === 'spindash' ||
          this.fireDashFrames > 0 ||
          this.bubbleDropActive ||
          this.isSuper ||
          this.isGliding;
        if (isAttacking || this.vy > 0.5) {
          m.broken = true;
          if (this.bubbleDropActive) {
            this.bubbleDropActive = false;
            this.shieldAbilityUsed = false;
            this.vy = -6.8;
            this.sound.playBubbleBounce(true);
            this.particles.emitBubbleBurst(mx, my);
          } else if (!this.grounded && this.vy > 0) {
            this.vy = -4.5;
          }
          this.sound.playBadnikPop();
          this.particles.emitBadnikExplosion(mx, my);
          this.applyMonitorReward(m.content, mx, my);
        }
      }
    }

    // Springs
    for (const sp of this.stage.springs) {
      if (sp.bounceTimer > 0) sp.bounceTimer--;
      const sx = sp.x + 12;
      const sy = sp.y + 8;
      if (Math.abs(this.px - sx) < 18 && Math.abs(this.py + 8 - sy) < 18) {
        sp.bounceTimer = 14;
        this.grounded = false;
        this.activeLoop = null;
        this.isRolling = false;
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.actionState = 'spring';
        if (sp.dir === 'up') {
          this.vy = -sp.power;
        } else if (sp.dir === 'right') {
          this.vx = sp.power;
          this.gsp = sp.power;
        } else if (sp.dir === 'left') {
          this.vx = -sp.power;
          this.gsp = -sp.power;
        }
        this.sound.playSpring();
      }
    }

    // Checkpoints
    for (const cp of this.stage.checkpoints) {
      if (cp.spinTimer > 0) cp.spinTimer--;
      if (!cp.activated && Math.abs(this.px - cp.x) < 16 && Math.abs(this.py - (cp.y - 16)) < 28) {
        cp.activated = true;
        cp.spinTimer = 30;
        this.respawnX = cp.x;
        this.respawnY = cp.y - 16;
        this.checkpointTimeFrames = this.timeFrames;
        this.sound.playCheckpoint();
        this.particles.emitRingSparkle(cp.x, cp.y - 32, '#40a8ff');
      }
    }

    // Secret Giant Ring (Chaos Emerald)
    if (this.stage.giantRing && !this.stage.giantRing.collected) {
      const gr = this.stage.giantRing;
      if (Math.hypot(this.px - gr.x, this.py - gr.y) < 26) {
        gr.collected = true;
        this.emeralds = Math.min(7, this.emeralds + 1);
        this.addScore(1000);
        this.sound.playSuperTransform();
        this.particles.emitRingSparkle(gr.x, gr.y, '#40f880');
        this.particles.emitScoreText('ESMERALDA!', gr.x - 24, gr.y - 20, '#68ff98');
        this.achievements.recordProgress('chaos_emerald', 1, 'max');
      }
    }

    // Goal Signpost
    if (this.stage.signpost) {
      const sign = this.stage.signpost;
      if (!sign.triggered && this.px >= sign.x) {
        sign.triggered = true;
        sign.spinTimer = 75;
        this.sound.playSignpost();
        this.triggerActClear();
      } else if (sign.triggered && !sign.settled) {
        sign.spinTimer--;
        if (sign.spinTimer <= 0) {
          sign.settled = true;
        }
      }
    }
  }

  private applyMonitorReward(content: MonitorContent, x: number, y: number) {
    switch (content) {
      case 'rings_10':
        for (let i = 0; i < 10; i++) this.collectRing(false);
        this.sound.playRing();
        this.particles.emitScoreText('+10 ANÉIS', x - 18, y - 18, '#ffe840');
        break;
      case 'shield_classic':
        this.shield = 'classic';
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.sound.playShield();
        this.particles.emitScoreText('ESCUDO', x - 14, y - 18, '#60c4ff');
        break;
      case 'shield_flame':
        this.shield = 'flame';
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.sound.playShield();
        this.particles.emitScoreText('FOGO', x - 10, y - 18, '#ff8830');
        break;
      case 'shield_bubble':
        this.shield = 'bubble';
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.airFrames = 1080;
        this.sound.playShield();
        this.particles.emitScoreText('BOLHA', x - 12, y - 18, '#58f0e0');
        break;
      case 'shield_lightning':
        this.shield = 'lightning';
        this.shieldAbilityUsed = false;
        this.fireDashFrames = 0;
        this.bubbleDropActive = false;
        this.sound.playShield();
        this.particles.emitScoreText('RAIO', x - 10, y - 18, '#ffe840');
        break;
      case 'speed_shoes':
        this.speedShoesFrames = 900; // 15s
        this.sound.setTempoMultiplier(1.35);
        this.sound.playShield();
        break;
      case 'invincibility':
        this.invincibleFrames = 900;
        this.sound.playMusic('invincible', true);
        break;
      case 'extra_life':
        this.lives++;
        this.sound.playExtraLife();
        this.particles.emitScoreText('1-UP', x - 12, y - 18, '#68ff98');
        break;
      case 'eggman':
        this.damagePlayer();
        break;
    }
  }

  private collectRing(playSfx: boolean = true) {
    const ringVal = this.activeUpdateManifest?.patchData?.gameplay?.ringValue ?? 1;
    this.rings += ringVal;
    this.addScore(10 * ringVal);
    if (playSfx) {
      this.sound.playRing();
    }
    this.achievements.recordProgress('first_ring', 1, 'max');
    this.achievements.recordProgress('ring_hoarder', this.rings, 'max');

    if (this.rings % 100 === 0) {
      this.lives++;
      this.sound.playExtraLife();
      this.particles.emitScoreText('1-UP', this.px - 10, this.py - 24, '#68ff98');
    }
  }

  private updateBadniks() {
    const isAttacking =
      this.actionState === 'jump' ||
      this.actionState === 'roll' ||
      this.actionState === 'spindash' ||
      this.actionState === 'glide' ||
      this.fireDashFrames > 0 ||
      this.bubbleDropActive ||
      this.invincibleFrames > 0 ||
      this.isSuper ||
      Boolean(this.activeLoop);

    for (const b of this.stage.badniks) {
      if (!b.alive) continue;
      b.timer++;

      if (b.kind === 'chopper') {
        b.vy += 0.16;
        b.y += b.vy;
        if (b.y >= b.startY) {
          b.y = b.startY;
          b.vy = -5.6;
        }
      } else if (b.kind === 'buzzbomber') {
        b.x += b.vx;
        if (Math.abs(b.x - b.startX) > b.patrolRange) {
          b.vx = -b.vx;
        }
        b.facing = b.vx >= 0 ? 'right' : 'left';
        b.y = b.startY + Math.sin(b.timer * 0.07) * 8;
        b.shootCooldown--;
        if (b.shootCooldown <= 0 && Math.abs(this.px - b.x) < 160) {
          b.shootCooldown = 140;
          const dir = this.px >= b.x ? 1 : -1;
          this.projectiles.push({
            x: b.x + dir * 10,
            y: b.y + 4,
            vx: dir * 2.1,
            vy: 1.5,
            life: 110,
            color: '#ff9030',
          });
        }
      } else {
        b.x += b.vx;
        if (Math.abs(b.x - b.startX) > b.patrolRange) {
          b.vx = -b.vx;
        }
        b.facing = b.vx >= 0 ? 'right' : 'left';
      }

      // Player Collision
      if (Math.abs(this.px - b.x) < 18 && Math.abs(this.py - b.y) < 18) {
        if (isAttacking) {
          b.alive = false;
          if (this.bubbleDropActive) {
            this.bubbleDropActive = false;
            this.shieldAbilityUsed = false;
            this.vy = -6.8;
            this.sound.playBubbleBounce(true);
            this.particles.emitBubbleBurst(b.x, b.y);
          } else if (!this.grounded && this.vy > 0) {
            this.vy = -5.4;
          }
          const baseEnemyPts = this.activeUpdateManifest?.patchData?.gameplay?.enemyScore ?? 100;
          const comboMult = !this.grounded ? [1, 2, 5, 10][Math.min(3, this.airComboCount)] : 1;
          if (!this.grounded) {
            this.airComboCount++;
          }
          const enemyPts = baseEnemyPts * comboMult;
          this.addScore(enemyPts);
          this.sound.playBadnikPop();
          this.particles.emitBadnikExplosion(b.x, b.y);
          this.particles.emitScoreText(
            comboMult > 1 ? `${enemyPts} x${comboMult}!` : String(enemyPts),
            b.x - 10,
            b.y - 16,
            comboMult > 1 ? '#fde047' : '#ffffff'
          );
          const kinds: Array<RescuedAnimal['kind']> = ['flicky', 'ricky', 'pocky'];
          this.rescuedAnimals.push({
            x: b.x,
            y: b.y,
            vx: (Math.random() - 0.5) * 1.4,
            vy: -3.2,
            kind: kinds[b.id % 3],
            life: 90,
          });
          this.achievements.recordProgress('badnik_buster', 1, 'add');
        } else {
          this.damagePlayer();
        }
      }
    }
  }

  private updateScatteredRings() {
    for (let i = this.scatteredRings.length - 1; i >= 0; i--) {
      const sr = this.scatteredRings[i];
      sr.life++;
      if (sr.pickupDelay > 0) sr.pickupDelay--;
      sr.vy += 0.14;
      sr.x += sr.vx;
      sr.y += sr.vy;

      const tile = this.getTileAtWorld(sr.x, sr.y + 6);
      if (tile && (tile.kind === 'solid' || tile.kind === 'ice') && sr.vy > 0) {
        sr.y = Math.floor((sr.y + 6) / 16) * 16 - 6;
        sr.vy = -sr.vy * 0.72;
      }

      if (sr.pickupDelay === 0 && Math.hypot(this.px - sr.x, this.py - sr.y) < 18) {
        this.collectRing();
        const vis = this.activeUpdateManifest?.patchData?.visuals;
        this.particles.emitRingSparkle(
          sr.x,
          sr.y,
          vis?.ringParticleColor || '#fff468',
          vis?.particleScale ?? 1
        );
        this.scatteredRings.splice(i, 1);
        continue;
      }

      if (sr.life >= sr.maxLife) {
        this.scatteredRings.splice(i, 1);
      }
    }
  }

  private updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life--;
      p.x += p.vx;
      p.y += p.vy;

      if (!p.fromPlayer && Math.hypot(this.px - p.x, this.py - p.y) < 14) {
        if (
          this.shield === 'flame' ||
          this.shield === 'bubble' ||
          this.shield === 'lightning' ||
          this.isSuper ||
          this.invincibleFrames > 0
        ) {
          this.projectiles.splice(i, 1);
          continue;
        }
        this.damagePlayer();
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateRescuedAnimals() {
    for (let i = this.rescuedAnimals.length - 1; i >= 0; i--) {
      const a = this.rescuedAnimals[i];
      a.life--;
      a.vy += 0.14;
      a.x += a.vx;
      a.y += a.vy;
      if (a.vy > 0 && this.getTileAtWorld(a.x, a.y + 4)?.kind === 'solid') {
        a.vy = -2.4;
      }
      if (a.life <= 0) this.rescuedAnimals.splice(i, 1);
    }
  }

  private updateBoss() {
    const boss = this.stage.boss;
    if (!boss) return;

    if (!boss.active && !boss.defeated && this.px >= boss.arenaMinX + 48) {
      boss.active = true;
      this.bossLockActive = true;
      if (!this.isSuper && this.invincibleFrames === 0) {
        this.sound.playMusic('boss', true);
      }
    }
    if (!boss.active) return;

    if (boss.defeated) {
      boss.explodeTimer--;
      if (boss.explodeTimer % 7 === 0) {
        this.particles.emitBadnikExplosion(
          boss.x + (Math.random() - 0.5) * 32,
          boss.y + (Math.random() - 0.5) * 24,
          true
        );
        this.sound.playBadnikPop();
      }
      if (boss.explodeTimer <= 0) {
        boss.active = false;
        this.bossLockActive = false;
        this.triggerActClear();
      }
      return;
    }

    if (boss.hitFlash > 0) boss.hitFlash--;
    if (boss.invulnTimer > 0) boss.invulnTimer--;
    boss.phaseTimer++;

    boss.x += boss.vx;
    if (boss.x < boss.arenaMinX + 40) {
      boss.x = boss.arenaMinX + 40;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x > boss.arenaMaxX - 40) {
      boss.x = boss.arenaMaxX - 40;
      boss.vx = -Math.abs(boss.vx);
    }
    boss.y += Math.sin(boss.phaseTimer * 0.06) * 0.45;

    if (boss.kind === 'wrecking_ball') {
      boss.ballAngle = Math.sin(boss.phaseTimer * 0.045) * 0.95;
      const bx = boss.x + Math.sin(boss.ballAngle) * boss.ballLength;
      const by = boss.y + 14 + Math.cos(boss.ballAngle) * boss.ballLength;
      if (Math.hypot(this.px - bx, this.py - by) < 22) {
        this.damagePlayer();
      }
    } else if (boss.kind === 'laser_egg') {
      if (boss.phaseTimer % 110 === 0) {
        this.projectiles.push({
          x: boss.x,
          y: boss.y + 12,
          vx: Math.sign(this.px - boss.x) * 2.2,
          vy: 2.2,
          life: 120,
          color: '#ff3878',
        });
      }
    }

    // Player attacking Eggmobile
    if (Math.abs(this.px - boss.x) < 28 && Math.abs(this.py - boss.y) < 24) {
      const attacking =
        this.actionState === 'jump' ||
        this.actionState === 'roll' ||
        this.actionState === 'spindash' ||
        this.fireDashFrames > 0 ||
        this.bubbleDropActive ||
        this.isSuper ||
        this.invincibleFrames > 0;
      if (attacking && boss.invulnTimer === 0) {
        boss.hp--;
        boss.hitFlash = 18;
        boss.invulnTimer = 26;
        if (this.bubbleDropActive) {
          this.bubbleDropActive = false;
          this.shieldAbilityUsed = false;
          this.vy = -6.8;
          this.particles.emitBubbleBurst(boss.x, boss.y);
        } else {
          this.vy = -5.2;
        }
        this.fireDashFrames = 0;
        this.vx = -this.vx * 0.6;
        this.sound.playBossHit();
        this.camera.triggerShake(4, 12);
        this.addScore(200);
        this.particles.emitScoreText('200', boss.x - 10, boss.y - 24);

        if (boss.hp <= 0) {
          boss.defeated = true;
          boss.explodeTimer = 64;
          this.addScore(1000);
          this.achievements.recordProgress('eggman_defeated', 1, 'max');
        }
      } else if (!attacking) {
        this.damagePlayer();
      }
    }
  }

  private updateUnderwater() {
    if (this.stage.waterLevelY === null) {
      this.isUnderwater = false;
      return;
    }
    const nowSubmerged = this.py > this.stage.waterLevelY;
    if (nowSubmerged !== this.isUnderwater) {
      this.isUnderwater = nowSubmerged;
      this.particles.emitWaterSplash(this.px, this.stage.waterLevelY);
      if (!nowSubmerged) {
        this.airFrames = 1080;
      }
    }

    if (this.isUnderwater && this.shield !== 'bubble' && !this.isSuper) {
      this.airFrames--;
      if (this.tick % 45 === 0) {
        this.particles.emitBubble(this.px + 4, this.py - 12);
      }
      if (this.airFrames > 0 && this.airFrames <= 300 && this.airFrames % 60 === 0) {
        this.sound.playDrownBeep();
      }
      if (this.airFrames <= 0) {
        this.killPlayer();
      }
    }
  }

  private activateSuperSonic() {
    this.isSuper = true;
    this.sound.playSuperTransform();
    this.sound.setTempoMultiplier(1.2);
    this.sound.playMusic('super_sonic', true);
    this.camera.triggerShake(4, 15);
    this.particles.emitRingSparkle(this.px, this.py, '#ffe840');
    this.achievements.recordProgress('super_sonic', 1, 'max');
  }

  public damagePlayer() {
    if (this.invulnFrames > 0 || this.invincibleFrames > 0 || this.isSuper || this.actionState === 'dead') {
      return;
    }

    if (this.shield !== 'none') {
      this.shield = 'none';
      this.shieldAbilityUsed = false;
      this.fireDashFrames = 0;
      this.bubbleDropActive = false;
      this.lightningJumpFlashFrames = 0;
      this.invulnFrames = 110;
      this.actionState = 'hurt';
      this.grounded = false;
      this.activeLoop = null;
      this.vx = this.facing === 'right' ? -2.2 : 2.2;
      this.vy = -4.2;
      this.sound.playHurt();
      return;
    }

    if (this.rings > 0) {
      const count = Math.min(28, this.rings);
      this.rings = 0;
      this.invulnFrames = 120;
      this.actionState = 'hurt';
      this.grounded = false;
      this.activeLoop = null;
      this.vx = this.facing === 'right' ? -2.4 : 2.4;
      this.vy = -4.6;
      this.sound.playRingScatter();
      this.camera.triggerShake(3.5, 10);

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count;
        const speed = 2.4 + (i % 3) * 0.75;
        this.scatteredRings.push({
          x: this.px,
          y: this.py - 6,
          vx: Math.cos(angle) * speed,
          vy: -Math.abs(Math.sin(angle) * speed) - 1.8,
          life: 0,
          maxLife: 240,
          pickupDelay: 35,
        });
      }
      return;
    }

    this.killPlayer();
  }

  public killPlayer() {
    if (this.actionState === 'dead') return;
    this.actionState = 'dead';
    this.activeLoop = null;
    this.grounded = false;
    this.vx = 0;
    this.vy = -6.8;
    this.shield = 'none';
    this.shieldAbilityUsed = false;
    this.fireDashFrames = 0;
    this.bubbleDropActive = false;
    this.lightningJumpFlashFrames = 0;
    this.isSuper = false;
    this.sound.playHurt();
  }

  private handleLifeLost() {
    this.lives--;
    if (this.lives <= 0) {
      this.screenState = 'GAME_OVER';
      this.sound.playMusic('none');
      this.onScreenChange?.('GAME_OVER', null);
    } else {
      this.resetPlayerToCheckpoint(true);
      this.sound.setTempoMultiplier(1.0);
      this.sound.playMusic(this.stage.musicTrack as SonicMusicTrack, true);
    }
    this.emitStats();
  }

  private triggerActClear() {
    const timeSec = Math.floor(this.timeFrames / 60);
    const timeBonus =
      timeSec < 30 ? 50000 : timeSec < 45 ? 10000 : timeSec < 60 ? 5000 : timeSec < 90 ? 3000 : 500;
    const ringBonus = this.rings * 100;
    const perfectBonus = this.rings >= 50 ? 2000 : 0;
    let emeraldEarned = false;

    if (this.rings >= 50 && this.emeralds < 7) {
      this.emeralds++;
      emeraldEarned = true;
      this.achievements.recordProgress('chaos_emerald', 1, 'max');
    }

    const totalAdded = timeBonus + ringBonus + perfectBonus;
    this.addScore(totalAdded);

    this.lastActBreakdown = {
      zoneName: this.stage.zoneName,
      actNumber: this.stage.actNumber,
      timeSec,
      rings: this.rings,
      timeBonus,
      ringBonus,
      perfectBonus,
      totalAdded,
      emeraldEarned,
    };

    this.screenState = 'ACT_CLEAR';
    this.actClearCountdown = 120;
    this.sound.setTempoMultiplier(1.0);
    this.sound.playMusic('act_clear', true);
    this.emitStats();
    this.onScreenChange?.('ACT_CLEAR', this.lastActBreakdown);
  }

  private addScore(points: number) {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      updateTopScore(this.highScore);
    }
  }

  public getStats(): GameStats {
    return {
      score: this.score,
      highScore: this.highScore,
      rings: this.rings,
      lives: this.lives,
      timeSec: Math.floor(this.timeFrames / 60),
      zoneName: this.stage.zoneName,
      actNumber: this.stage.actNumber,
      stageId: this.stage.id,
      theme: this.stage.theme,
      character: this.character,
      shield: this.shield,
      isSuper: this.isSuper,
      emeralds: this.emeralds,
      speedShoesSec: Math.ceil(this.speedShoesFrames / 60),
      invincibleSec: Math.ceil(this.invincibleFrames / 60),
      airSec: this.isUnderwater && this.shield !== 'bubble' ? Math.max(0, Math.ceil(this.airFrames / 60)) : null,
      bossHp: this.bossLockActive && this.stage.boss ? this.stage.boss.hp : null,
      bossMaxHp: this.bossLockActive && this.stage.boss ? this.stage.boss.maxHp : null,
      difficulty: this.difficulty,
      speedPx: Math.round(Math.hypot(this.vx, this.vy) * 10) / 10,
      activePatchVersion: this.activeUpdateManifest?.version ?? null,
      activePatchTitle: this.activeUpdateManifest?.patchData?.visuals?.updateTitle ?? null,
      activePatchNotes: this.activeUpdateManifest?.notes ?? null,
      hudAccent: this.activeUpdateManifest?.patchData?.visuals?.hudAccent ?? null,
      motd: this.activeUpdateManifest?.patchData?.gameplay?.motd ?? null,
      appliedSystemUpdateId: this.appliedSystemUpdateId,
    };
  }

  private emitStats() {
    this.onStatsUpdate?.(this.getStats());
  }

  private findGroundShadowY(): number | null {
    const tx = Math.floor(this.px / 16);
    if (tx < 0 || tx >= this.stage.widthTiles) return null;
    const localCol = Math.max(0, Math.min(15, Math.floor(this.px - tx * 16)));
    const startTy = Math.max(0, Math.floor((this.py + 12) / 16));
    const endTy = Math.min(this.stage.heightTiles - 1, startTy + 6);
    let bestY: number | null = null;

    for (let ty = startTy; ty <= endTy; ty++) {
      const tile = this.stage.tiles[ty]?.[tx];
      if (!tile || tile.kind === 'empty' || tile.collapsed) continue;
      if (
        tile.kind === 'solid' ||
        tile.kind === 'ice' ||
        tile.kind === 'collapse' ||
        tile.kind === 'platform' ||
        tile.kind === 'bridge' ||
        tile.kind === 'lava'
      ) {
        bestY = ty * 16;
        break;
      }
      if (tile.kind === 'slope' && tile.heights) {
        const colH = tile.heights[localCol] ?? 0;
        if (colH > 0) {
          bestY = ty * 16 + (16 - colH);
          break;
        }
      }
    }

    for (const plat of this.stage.platforms) {
      if (this.px >= plat.x && this.px <= plat.x + plat.width && plat.y >= this.py + 12) {
        if (bestY === null || plat.y < bestY) {
          bestY = plat.y;
        }
      }
    }
    return bestY;
  }

  public render(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const camY = this.camera.renderY;
    const rawVisuals = this.activeUpdateManifest?.patchData?.visuals;
    const visuals = {
      ...rawVisuals,
      enhancedGraphics:
        this.enhancedGraphics && rawVisuals?.enhancedGraphics !== false,
    };

    this.renderer.drawStage(
      ctx,
      this.stage,
      camX,
      camY,
      this.viewWidth,
      this.viewHeight,
      this.tick,
      this.scatteredRings,
      this.projectiles,
      this.rescuedAnimals,
      this.character,
      visuals
    );

    if (this.screenState !== 'TITLE_MENU') {
      if (!this.grounded && this.enhancedGraphics && this.actionState !== 'dead') {
        const shadowY = this.findGroundShadowY();
        if (shadowY !== null) {
          this.renderer.drawGroundShadow(
            ctx,
            this.px - camX,
            shadowY - camY,
            shadowY - (this.py + 14)
          );
        }
      }
      if (this.enhancedGraphics && this.afterimages.length > 0) {
        this.renderer.drawAfterimages(ctx, this.afterimages, camX, camY);
      }

      this.renderer.drawCharacter(
        ctx,
        this.character,
        this.actionState,
        this.px - camX,
        this.py - camY,
        this.facing,
        this.groundAngle,
        this.tick,
        this.shield,
        this.isSuper,
        this.invulnFrames,
        this.speedShoesFrames > 0,
        {
          fireDash: this.fireDashFrames > 0,
          bubbleDrop: this.bubbleDropActive,
          lightningFlash: this.lightningJumpFlashFrames > 0,
        }
      );
    }

    this.particles.render(ctx, camX, camY, this.viewWidth, this.viewHeight);

    if (
      this.screenState === 'PLAYING' &&
      this.enhancedGraphics &&
      this.zoneTitleCardFrames > 0
    ) {
      this.renderer.drawZoneTitleCard(
        ctx,
        this.stage.zoneName,
        this.stage.actNumber,
        this.zoneTitleCardFrames,
        this.zoneTitleCardDuration,
        this.viewWidth,
        this.viewHeight
      );
    }

    // Canvas-level Patch Version & Temporary "UPDATE APLICADO" Badge
    if (this.activeUpdateManifest && this.screenState === 'PLAYING') {
      const verText = `v${this.activeUpdateManifest.version}`;
      const titleText = visuals?.updateTitle ? `${verText} · ${visuals.updateTitle}` : verText;
      const accent = visuals?.hudAccent || '#34d399';

      ctx.save();
      ctx.font = 'bold 9px monospace';
      const badgeW = Math.min(this.viewWidth - 16, ctx.measureText(titleText).width + 14);
      ctx.fillStyle = 'rgba(9, 13, 22, 0.82)';
      ctx.fillRect(8, this.viewHeight - 20, badgeW, 14);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(8.5, this.viewHeight - 19.5, badgeW - 1, 13);
      ctx.fillStyle = accent;
      ctx.fillText(titleText, 14, this.viewHeight - 10);

      if (this.updateNoticeFrames > 0) {
        const bannerText = visuals?.updateTitle
          ? `UPDATE APLICADO · ${verText} — ${visuals.updateTitle}`
          : `UPDATE APLICADO · ${verText}`;
        ctx.font = 'bold 10px monospace';
        const tw = Math.min(this.viewWidth - 24, ctx.measureText(bannerText).width + 20);
        const bx = Math.round((this.viewWidth - tw) / 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(bx, 10, tw, 18);
        ctx.strokeStyle = accent;
        ctx.strokeRect(bx + 0.5, 10.5, tw - 1, 17);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(bannerText, bx + 10, 22);
      }
      ctx.restore();
    }
  }
}
