/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { LiveAssetBundle } from './liveAssets.ts';
import {
  BadnikEntity,
  BossArena,
  CharacterId,
  CheckpointEntity,
  GiantRingEntity,
  GoalSignpost,
  LiveVisualPatch,
  LoopStructure,
  MonitorContent,
  MonitorEntity,
  MovingPlatformEntity,
  PlayerActionState,
  ProjectileEntity,
  RescuedAnimal,
  RingEntity,
  ScatteredRing,
  ShieldType,
  SonicStageData,
  SpringEntity,
  TerrainTile,
  ZoneTheme,
} from './types.ts';

interface ThemePalette {
  skyTop: string;
  skyBottom: string;
  hillFar: string;
  hillNear: string;
  waterTop: string;
  waterDeep: string;
  dirtA: string;
  dirtB: string;
  topLight: string;
  topMid: string;
  topDark: string;
}

const THEME_PALETTES: Record<ZoneTheme, ThemePalette> = {
  green_hill: {
    skyTop: '#1838d8',
    skyBottom: '#68b8fc',
    hillFar: '#2870d8',
    hillNear: '#189838',
    waterTop: '#2878f8',
    waterDeep: '#1040b0',
    dirtA: '#a84808',
    dirtB: '#5c2204',
    topLight: '#48f030',
    topMid: '#18b018',
    topDark: '#0c5c10',
  },
  marble: {
    skyTop: '#241448',
    skyBottom: '#6c3880',
    hillFar: '#3e245c',
    hillNear: '#4c3858',
    waterTop: '#f85018',
    waterDeep: '#b01808',
    dirtA: '#645478',
    dirtB: '#443658',
    topLight: '#a0c860',
    topMid: '#689838',
    topDark: '#385820',
  },
  ice_cap: {
    skyTop: '#0b183c',
    skyBottom: '#2c68a8',
    hillFar: '#244880',
    hillNear: '#4888c8',
    waterTop: '#38a0e8',
    waterDeep: '#144880',
    dirtA: '#2860a8',
    dirtB: '#183c78',
    topLight: '#f4fcff',
    topMid: '#9cd8fc',
    topDark: '#4898d8',
  },
  star_light: {
    skyTop: '#070a18',
    skyBottom: '#1c2448',
    hillFar: '#141a34',
    hillNear: '#222c50',
    waterTop: '#101838',
    waterDeep: '#080c20',
    dirtA: '#303854',
    dirtB: '#1c2238',
    topLight: '#f8b830',
    topMid: '#98a4c0',
    topDark: '#48506c',
  },
};

export class SonicRenderer {
  private liveAssets: LiveAssetBundle | null = null;

  public setLiveAssets(bundle: LiveAssetBundle | null) {
    this.liveAssets = bundle;
  }

  public drawParallaxBackground(
    ctx: CanvasRenderingContext2D,
    theme: ZoneTheme,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    tick: number,
    visualOverride?: LiveVisualPatch
  ) {
    const pal = THEME_PALETTES[theme];
    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, visualOverride?.skyTop || pal.skyTop);
    grad.addColorStop(1, visualOverride?.skyBottom || pal.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Draw retro sunset sun disc when custom sky colors are patched in
    if (visualOverride?.skyTop || visualOverride?.skyBottom) {
      const sunX = Math.round(viewW * 0.72 - (camX * 0.04) % 40);
      const sunY = 64;
      ctx.save();
      ctx.fillStyle = visualOverride?.skyBottom || '#fb923c';
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.liveAssets?.backgroundImage?.image) {
      const bgImg = this.liveAssets.backgroundImage.image;
      if (bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.drawImage(bgImg, 0, 0, viewW, viewH);
        ctx.restore();
      }
    }

    if (theme === 'green_hill') {
      // Drifting clouds
      const cloudOffset = Math.floor(camX * 0.12 + tick * 0.2);
      ctx.fillStyle = visualOverride?.skyBottom ? '#fed7aa' : '#fcfcfc';
      for (let i = -1; i < 6; i++) {
        const cx = ((i * 115 - cloudOffset) % (viewW + 140)) + (i * 115 - cloudOffset < -120 ? viewW + 140 : 0);
        const cy = 22 + (i % 2) * 18;
        ctx.fillRect(Math.round(cx), cy, 44, 10);
        ctx.fillRect(Math.round(cx + 8), cy - 6, 26, 6);
        ctx.fillStyle = '#c8e4fc';
        ctx.fillRect(Math.round(cx + 2), cy + 8, 40, 3);
        ctx.fillStyle = '#fcfcfc';
      }

      // Distant mountains
      const farOffset = camX * 0.18;
      ctx.fillStyle = pal.hillFar;
      for (let i = -1; i < 7; i++) {
        const mx = Math.floor(i * 96 - (farOffset % 96));
        ctx.beginPath();
        ctx.moveTo(mx, 148);
        ctx.lineTo(mx + 48, 86 + (i % 2) * 14);
        ctx.lineTo(mx + 96, 148);
        ctx.closePath();
        ctx.fill();
      }

      // Lush green hills + waterfalls
      const midOffset = camX * 0.3;
      for (let i = -1; i < 6; i++) {
        const hx = Math.floor(i * 110 - (midOffset % 110));
        ctx.fillStyle = pal.hillNear;
        ctx.fillRect(hx, 126, 112, 34);
        ctx.fillStyle = '#2cd048';
        ctx.fillRect(hx + 12, 118, 72, 10);

        // Animated waterfall strips + shimmering splash foam
        if (i % 2 === 0) {
          ctx.fillStyle = '#78d8ff';
          ctx.fillRect(hx + 34, 126, 14, 34);
          ctx.fillStyle = '#ffffff';
          const dropY = 126 + ((tick * 2) % 30);
          ctx.fillRect(hx + 36, dropY, 4, 5);
          ctx.fillRect(hx + 42, 126 + ((tick * 2 + 15) % 30), 4, 5);
          const foamW = 16 + ((tick >> 2) % 2) * 2;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
          ctx.fillRect(hx + 33 - Math.floor((foamW - 14) / 2), 156, foamW, 4);
        }
      }

      // Shimmering ocean horizon
      const seaY = 158;
      ctx.fillStyle = pal.waterTop;
      ctx.fillRect(0, seaY, viewW, viewH - seaY);
      ctx.fillStyle = pal.waterDeep;
      ctx.fillRect(0, seaY + 28, viewW, viewH - seaY);
      ctx.fillStyle = '#98e8ff';
      for (let row = 0; row < 5; row++) {
        const ry = seaY + 4 + row * 9;
        const speed = 0.35 + row * 0.12;
        const shift = Math.floor(camX * speed + tick * (row % 2 === 0 ? 0.5 : -0.4));
        for (let x = -20; x < viewW + 20; x += 36) {
          const sx = x - (shift % 36);
          ctx.fillRect(sx, ry, 14 + row * 2, 2);
        }
      }
    } else if (theme === 'marble') {
      // Distant columns and ruins
      const farOffset = camX * 0.2;
      ctx.fillStyle = pal.hillFar;
      for (let i = -1; i < 7; i++) {
        const rx = Math.floor(i * 88 - (farOffset % 88));
        ctx.fillRect(rx + 10, 88, 16, 136);
        ctx.fillRect(rx + 54, 102, 14, 122);
        ctx.fillRect(rx + 6, 84, 24, 6);
      }
      // Glowing lava horizon
      ctx.fillStyle = '#d83810';
      ctx.fillRect(0, viewH - 36, viewW, 36);
      ctx.fillStyle = '#ff9028';
      const pulse = Math.sin(tick * 0.08) * 3;
      ctx.fillRect(0, viewH - 36 + Math.round(pulse), viewW, 4);
    } else if (theme === 'ice_cap') {
      // Aurora borealis bands
      ctx.fillStyle = 'rgba(72, 240, 200, 0.24)';
      for (let x = 0; x < viewW; x += 8) {
        const ay = 34 + Math.round(Math.sin((x + tick * 1.4) * 0.04) * 10);
        ctx.fillRect(x, ay, 8, 16);
      }
      // Glacial peaks
      const farOffset = camX * 0.22;
      for (let i = -1; i < 7; i++) {
        const px = Math.floor(i * 90 - (farOffset % 90));
        ctx.fillStyle = pal.hillFar;
        ctx.beginPath();
        ctx.moveTo(px, viewH);
        ctx.lineTo(px + 45, 92 + (i % 2) * 18);
        ctx.lineTo(px + 90, viewH);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e8f8ff';
        ctx.beginPath();
        ctx.moveTo(px + 30, 116 + (i % 2) * 12);
        ctx.lineTo(px + 45, 92 + (i % 2) * 18);
        ctx.lineTo(px + 60, 116 + (i % 2) * 12);
        ctx.closePath();
        ctx.fill();
      }
      // Drifting snow
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 24; i++) {
        const sx = (i * 53 + tick * (1 + (i % 2))) % viewW;
        const sy = (i * 37 + tick * 1.6) % viewH;
        ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2);
      }
    } else if (theme === 'star_light') {
      // Twinkling night stars
      for (let i = 0; i < 36; i++) {
        const sx = (i * 61 - Math.floor(camX * 0.06)) % viewW;
        const wx = sx < 0 ? sx + viewW : sx;
        const sy = 12 + ((i * 29) % 110);
        ctx.fillStyle = (tick + i * 7) % 40 < 10 ? '#ffd860' : '#ffffff';
        ctx.fillRect(wx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
      // City towers
      const cityOffset = camX * 0.22;
      for (let i = -1; i < 9; i++) {
        const bx = Math.floor(i * 64 - (cityOffset % 64));
        const bh = 70 + ((i * 23) % 55);
        const by = viewH - bh;
        ctx.fillStyle = '#141c3a';
        ctx.fillRect(bx, by, 48, bh);
        ctx.fillStyle = '#f8c840';
        for (let wy = by + 8; wy < viewH - 16; wy += 12) {
          for (let wx = bx + 6; wx < bx + 42; wx += 10) {
            if (((wx + wy) % 3) !== 0) {
              ctx.fillRect(wx, wy, 4, 5);
            }
          }
        }
      }
    }
    void camY;
  }

  public drawPalmTree(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number) {
    // Trunk
    for (let seg = 0; seg < 6; seg++) {
      ctx.fillStyle = seg % 2 === 0 ? '#985820' : '#703810';
      ctx.fillRect(sx - 3 + Math.round(Math.sin(seg * 0.5) * 2), sy - seg * 8, 6, 8);
    }
    // Fronds
    const sway = Math.round(Math.sin(tick * 0.06) * 1);
    ctx.fillStyle = '#18b828';
    ctx.fillRect(sx - 20, sy - 50 + sway, 18, 5);
    ctx.fillRect(sx + 2, sy - 50 - sway, 18, 5);
    ctx.fillRect(sx - 15, sy - 56, 30, 5);
    ctx.fillStyle = '#60f848';
    ctx.fillRect(sx - 14, sy - 54, 28, 3);
  }

  public drawGreenHillFlower(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, seed: number) {
    const sway = Math.round(Math.sin(tick * 0.08 + seed) * 1);
    // Stem + leaves
    ctx.fillStyle = '#189828';
    ctx.fillRect(sx - 1, sy - 14, 2, 14);
    ctx.fillStyle = '#48e838';
    ctx.fillRect(sx - 5, sy - 7, 4, 2);
    ctx.fillRect(sx + 1, sy - 9, 4, 2);
    // Animated classic Green Hill sunflower head
    const cx = sx + sway;
    const cy = sy - 16;
    const petalColor = ((tick >> 4) + seed) % 2 === 0 ? '#ffe838' : '#ffb820';
    ctx.fillStyle = petalColor;
    ctx.fillRect(cx - 5, cy - 3, 10, 6);
    ctx.fillRect(cx - 3, cy - 5, 6, 10);
    ctx.fillStyle = '#a84808';
    ctx.fillRect(cx - 2, cy - 2, 4, 4);
  }

  public drawGroundShadow(ctx: CanvasRenderingContext2D, sx: number, groundSy: number, heightDist: number) {
    if (heightDist < 2 || heightDist > 88) return;
    const ratio = 1 - heightDist / 88;
    const rx = Math.max(4, Math.round(10 * ratio));
    const ry = Math.max(1.5, 2.8 * ratio);
    ctx.save();
    ctx.fillStyle = `rgba(6, 10, 22, ${(0.42 * ratio).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(Math.round(sx), Math.round(groundSy), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  public drawAfterimages(
    ctx: CanvasRenderingContext2D,
    ghosts: Array<{
      x: number;
      y: number;
      facing: 'left' | 'right';
      state: PlayerActionState;
      angle: number;
      alpha: number;
      tint: string;
    }>,
    camX: number,
    camY: number
  ) {
    for (let i = 0; i < ghosts.length; i++) {
      const g = ghosts[i];
      if (g.alpha <= 0.02) continue;
      const sx = Math.round(g.x - camX);
      const sy = Math.round(g.y - camY);
      ctx.save();
      ctx.globalAlpha = g.alpha;
      ctx.translate(sx, sy);
      if (g.state !== 'jump' && g.state !== 'roll' && g.state !== 'spindash' && Math.abs(g.angle) > 0.04) {
        ctx.rotate(g.angle);
      }
      if (g.facing === 'left') {
        ctx.scale(-1, 1);
      }
      ctx.fillStyle = g.tint;
      if (g.state === 'jump' || g.state === 'roll' || g.state === 'spindash') {
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-7, -15, 14, 13);
        ctx.fillRect(-13, -11, 7, 4);
        ctx.fillRect(-6, -2, 12, 11);
        ctx.fillRect(-4, 9, 9, 6);
      }
      ctx.restore();
    }
  }

  public drawZoneTitleCard(
    ctx: CanvasRenderingContext2D,
    zoneName: string,
    actNumber: number,
    framesLeft: number,
    totalFrames: number,
    viewW: number,
    viewH: number
  ) {
    if (framesLeft <= 0) return;
    const elapsed = totalFrames - framesLeft;
    const enterT = Math.min(1, elapsed / 18);
    const exitT = framesLeft < 20 ? framesLeft / 20 : 1;
    const slide = Math.min(enterT, exitT);
    const ease = 1 - Math.pow(1 - slide, 3);

    const ribbonX = Math.round(-160 + ease * (viewW * 0.16 + 160));
    const bannerW = Math.min(viewW - 40, 228);
    const topY = Math.round(viewH * 0.24);

    ctx.save();
    // Vertical crimson Mega Drive ribbon
    const stripeX = Math.round(viewW * 0.14);
    const stripeY = Math.round(-120 + ease * 120);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(stripeX, stripeY, 34, 118);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(stripeX + 34, stripeY, 4, 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('STS', stripeX + 8, stripeY + 26);

    // Dark translucent title plate
    ctx.fillStyle = 'rgba(10, 16, 32, 0.92)';
    ctx.fillRect(ribbonX, topY, bannerW, 56);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ribbonX, topY, bannerW, 3);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(ribbonX, topY + 53, bannerW, 3);

    // Zone Name + ACT
    ctx.font = 'bold 14px "Press Start 2P", monospace';
    ctx.fillStyle = '#090d16';
    ctx.fillText(zoneName, ribbonX + 16, topY + 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(zoneName, ribbonX + 14, topY + 24);

    ctx.font = 'bold 9px "Press Start 2P", monospace';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`ZONE  ·  ACT ${actNumber}`, ribbonX + 16, topY + 44);
    ctx.restore();
  }

  public drawLoopStructure(
    ctx: CanvasRenderingContext2D,
    loop: LoopStructure,
    theme: ZoneTheme,
    camX: number,
    camY: number
  ) {
    const pal = THEME_PALETTES[theme];
    const cx = Math.round(loop.cx - camX);
    const cy = Math.round(loop.cy - camY);
    const outerR = loop.radius + 18;
    const innerR = loop.radius;

    // Outer backing ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    ctx.fillStyle = pal.dirtA;
    ctx.fill('evenodd');

    // Checkerboard accents around the loop ring
    ctx.fillStyle = pal.dirtB;
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      const rx = cx + Math.cos(rad) * (innerR + 9);
      const ry = cy + Math.sin(rad) * (innerR + 9);
      ctx.fillRect(Math.round(rx - 4), Math.round(ry - 4), 8, 8);
    }

    // Inner track lip (green grass or zone trim)
    ctx.beginPath();
    ctx.arc(cx, cy, innerR + 2, 0, Math.PI * 2);
    ctx.strokeStyle = pal.topMid;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = pal.topLight;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  public drawTile(
    ctx: CanvasRenderingContext2D,
    tile: TerrainTile,
    tx: number,
    ty: number,
    theme: ZoneTheme,
    camX: number,
    camY: number,
    tick: number
  ) {
    if (tile.kind === 'empty' || tile.collapsed) return;
    const pal = THEME_PALETTES[theme];
    const sx = tx * 16 - camX;
    const sy = ty * 16 - camY;

    if (tile.kind === 'solid' || tile.kind === 'collapse') {
      const wobble = tile.collapseTimer && tile.collapseTimer > 0 ? ((tick % 4) < 2 ? 1 : -1) : 0;
      const dy = sy + wobble;
      ctx.fillStyle = pal.dirtA;
      ctx.fillRect(sx, dy, 16, 16);
      // Iconic Green Hill checkerboard 8x8 blocks
      ctx.fillStyle = pal.dirtB;
      ctx.fillRect(sx + ((tx + ty) % 2 === 0 ? 0 : 8), dy, 8, 8);
      ctx.fillRect(sx + ((tx + ty) % 2 === 0 ? 8 : 0), dy + 8, 8, 8);

      if (tile.topDecor) {
        ctx.fillStyle = pal.topDark;
        ctx.fillRect(sx, dy, 16, 7);
        ctx.fillStyle = pal.topMid;
        ctx.fillRect(sx, dy, 16, 5);
        ctx.fillStyle = pal.topLight;
        ctx.fillRect(sx, dy, 16, 2);
      }
    } else if (tile.kind === 'slope' && tile.heights) {
      for (let col = 0; col < 16; col++) {
        const h = tile.heights[col] ?? 0;
        if (h <= 0) continue;
        const colTop = sy + (16 - h);
        const checker = ((tx * 2 + Math.floor(col / 8) + ty) % 2) === 0;
        ctx.fillStyle = checker ? pal.dirtA : pal.dirtB;
        ctx.fillRect(sx + col, colTop, 1, h);
        // Grass top along slope
        const lip = Math.min(h, 5);
        ctx.fillStyle = pal.topMid;
        ctx.fillRect(sx + col, colTop, 1, lip);
        ctx.fillStyle = pal.topLight;
        ctx.fillRect(sx + col, colTop, 1, 2);
      }
    } else if (tile.kind === 'platform' || tile.kind === 'bridge') {
      ctx.fillStyle = tile.kind === 'bridge' ? '#985018' : pal.topDark;
      ctx.fillRect(sx, sy, 16, 6);
      ctx.fillStyle = tile.kind === 'bridge' ? '#d88830' : pal.topMid;
      ctx.fillRect(sx, sy, 16, 4);
      ctx.fillStyle = tile.kind === 'bridge' ? '#fce078' : pal.topLight;
      ctx.fillRect(sx, sy, 16, 2);
    } else if (tile.kind === 'ice') {
      ctx.fillStyle = '#3890d8';
      ctx.fillRect(sx, sy, 16, 16);
      ctx.fillStyle = '#90e0ff';
      ctx.fillRect(sx, sy, 16, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx + 2, sy + 1, 12, 2);
    } else if (tile.kind === 'spikes_up') {
      ctx.fillStyle = '#707890';
      ctx.fillRect(sx, sy + 13, 16, 3);
      for (let i = 0; i < 2; i++) {
        const bx = sx + i * 8;
        ctx.fillStyle = '#d8e0f0';
        ctx.beginPath();
        ctx.moveTo(bx + 1, sy + 14);
        ctx.lineTo(bx + 4, sy + 2);
        ctx.lineTo(bx + 7, sy + 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#8894b0';
        ctx.fillRect(bx + 4, sy + 4, 2, 9);
      }
    } else if (tile.kind === 'lava') {
      ctx.fillStyle = '#d82808';
      ctx.fillRect(sx, sy, 16, 16);
      ctx.fillStyle = (tick + tx * 4) % 24 < 12 ? '#ff9820' : '#ffe040';
      ctx.fillRect(sx, sy, 16, 3);
    } else if (tile.kind === 'boost_right' || tile.kind === 'boost_left') {
      ctx.fillStyle = '#202838';
      ctx.fillRect(sx, sy + 10, 16, 6);
      const flash = Math.floor(tick / 4) % 2 === 0;
      ctx.fillStyle = flash ? '#ff3838' : '#ffd828';
      ctx.fillRect(sx + 2, sy + 11, 12, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tile.kind === 'boost_right' ? sx + 10 : sx + 3, sy + 11, 3, 3);
    }
  }

  public drawRing(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number, scale: number = 1) {
    const phase = Math.floor(tick / 5) % 4;
    const widths = [12, 8, 4, 8];
    const w = Math.max(3, Math.round(widths[phase] * scale));
    const h = Math.round(12 * scale);

    ctx.fillStyle = '#985000';
    ctx.fillRect(Math.round(sx - w / 2) - 1, Math.round(sy - h / 2) - 1, w + 2, h + 2);
    ctx.fillStyle = '#ffd820';
    ctx.fillRect(Math.round(sx - w / 2), Math.round(sy - h / 2), w, h);
    if (w >= 6) {
      ctx.clearRect(Math.round(sx - w / 4), Math.round(sy - h / 4), Math.max(2, Math.floor(w / 2)), Math.max(4, Math.floor(h / 2)));
      // Re-fill transparent hole? No! Use destination sky? Instead draw hollow ring segments!
    }
  }

  public drawRingHollow(ctx: CanvasRenderingContext2D, sx: number, sy: number, tick: number) {
    if (this.liveAssets?.ringSprite?.image) {
      const rImg = this.liveAssets.ringSprite.image;
      if (rImg.complete && rImg.naturalWidth > 0) {
        ctx.drawImage(rImg, Math.round(sx - 7), Math.round(sy - 7), 14, 14);
        return;
      }
    }
    const phase = Math.floor(tick / 5) % 4;
    const widths = [12, 8, 3, 8];
    const w = widths[phase];
    const rx = Math.round(sx - w / 2);
    const ry = Math.round(sy - 6);

    if (w <= 3) {
      ctx.fillStyle = '#ffe840';
      ctx.fillRect(rx, ry, 3, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(rx, ry + 2, 1, 4);
      return;
    }

    ctx.fillStyle = '#b06800';
    ctx.fillRect(rx, ry, w, 2);
    ctx.fillRect(rx, ry + 10, w, 2);
    ctx.fillRect(rx, ry + 2, 2, 8);
    ctx.fillRect(rx + w - 2, ry + 2, 2, 8);

    ctx.fillStyle = '#ffe030';
    ctx.fillRect(rx + 1, ry + 1, w - 2, 2);
    ctx.fillRect(rx + 1, ry + 9, w - 2, 2);
    ctx.fillRect(rx + 1, ry + 2, 2, 8);
    ctx.fillRect(rx + w - 3, ry + 2, 2, 8);

    ctx.fillStyle = '#fffcb0';
    ctx.fillRect(rx + 2, ry + 1, 3, 2);
  }

  public drawMonitor(ctx: CanvasRenderingContext2D, m: MonitorEntity, camX: number, camY: number, tick: number) {
    const sx = Math.round(m.x - camX);
    const sy = Math.round(m.y - camY);

    if (m.broken) {
      // Broken monitor base pedestal
      ctx.fillStyle = '#384054';
      ctx.fillRect(sx + 2, sy + 18, 20, 6);
      ctx.fillStyle = '#687490';
      ctx.fillRect(sx + 4, sy + 19, 16, 2);
      return;
    }

    // Outer casing
    ctx.fillStyle = '#202634';
    ctx.fillRect(sx, sy, 24, 24);
    ctx.fillStyle = '#707c98';
    ctx.fillRect(sx + 1, sy + 1, 22, 20);
    ctx.fillStyle = '#404860';
    ctx.fillRect(sx + 2, sy + 20, 20, 3);

    // CRT Screen
    ctx.fillStyle = '#101824';
    ctx.fillRect(sx + 3, sy + 3, 18, 15);

    // Subtle CRT static flicker
    if (tick % 16 < 2) {
      ctx.fillStyle = '#283850';
      ctx.fillRect(sx + 3, sy + 3, 18, 15);
      return;
    }

    const iconX = sx + 12;
    const iconY = sy + 10;
    const iconMap: Record<MonitorContent, () => void> = {
      rings_10: () => {
        ctx.fillStyle = '#ffd820';
        ctx.fillRect(iconX - 5, iconY - 5, 10, 10);
        ctx.fillStyle = '#101824';
        ctx.fillRect(iconX - 2, iconY - 2, 4, 4);
      },
      shield_classic: () => {
        ctx.fillStyle = '#38b0ff';
        ctx.fillRect(iconX - 5, iconY - 5, 10, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(iconX - 3, iconY - 3, 4, 4);
      },
      shield_flame: () => {
        ctx.fillStyle = '#ff6020';
        ctx.fillRect(iconX - 5, iconY - 4, 10, 9);
        ctx.fillStyle = '#ffe030';
        ctx.fillRect(iconX - 2, iconY - 6, 5, 7);
      },
      shield_bubble: () => {
        ctx.fillStyle = '#40e8d0';
        ctx.fillRect(iconX - 5, iconY - 5, 10, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(iconX - 3, iconY - 3, 3, 3);
      },
      shield_lightning: () => {
        ctx.fillStyle = '#ffe830';
        ctx.fillRect(iconX - 2, iconY - 6, 5, 6);
        ctx.fillRect(iconX - 4, iconY, 5, 6);
      },
      speed_shoes: () => {
        ctx.fillStyle = '#e82020';
        ctx.fillRect(iconX - 6, iconY - 2, 11, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(iconX - 6, iconY + 3, 11, 2);
      },
      invincibility: () => {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(iconX - 5, iconY - 1, 10, 2);
        ctx.fillRect(iconX - 1, iconY - 5, 2, 10);
        ctx.fillStyle = '#ffe840';
        ctx.fillRect(iconX - 3, iconY - 3, 6, 6);
      },
      extra_life: () => {
        ctx.fillStyle = '#1860e8';
        ctx.fillRect(iconX - 5, iconY - 5, 10, 9);
        ctx.fillStyle = '#f8c090';
        ctx.fillRect(iconX - 3, iconY, 6, 4);
      },
      eggman: () => {
        ctx.fillStyle = '#d82020';
        ctx.fillRect(iconX - 5, iconY - 4, 10, 8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(iconX - 4, iconY + 1, 8, 2);
      },
    };
    iconMap[m.content]();
  }

  public drawSpring(ctx: CanvasRenderingContext2D, s: SpringEntity, camX: number, camY: number) {
    const sx = Math.round(s.x - camX);
    const sy = Math.round(s.y - camY);
    const ext = s.bounceTimer > 0 ? 6 : 0;
    const capColor = s.color === 'red' ? '#e02020' : '#f8c818';

    if (s.dir === 'right' || s.dir === 'left') {
      ctx.fillStyle = '#505868';
      ctx.fillRect(sx, sy, 8, 22);
      ctx.fillStyle = '#a0a8b8';
      ctx.fillRect(s.dir === 'right' ? sx + 6 : sx - 6 - ext, sy + 6, 8 + ext, 10);
      ctx.fillStyle = capColor;
      ctx.fillRect(s.dir === 'right' ? sx + 12 + ext : sx - 8 - ext, sy, 6, 22);
      return;
    }

    // Base plate
    ctx.fillStyle = '#40485c';
    ctx.fillRect(sx + 2, sy + 12, 20, 4);
    // Coil
    ctx.fillStyle = '#b0b8c8';
    ctx.fillRect(sx + 7, sy + 6 - ext, 10, 6 + ext);
    // Top cap
    ctx.fillStyle = capColor;
    ctx.fillRect(sx, sy + 2 - ext, 24, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + 3, sy + 3 - ext, 18, 1);
  }

  public drawCheckpoint(ctx: CanvasRenderingContext2D, c: CheckpointEntity, camX: number, camY: number, tick: number) {
    const sx = Math.round(c.x - camX);
    const sy = Math.round(c.y - camY);
    ctx.fillStyle = '#606878';
    ctx.fillRect(sx - 2, sy - 28, 4, 28);
    ctx.fillStyle = '#d0d8e8';
    ctx.fillRect(sx - 1, sy - 28, 2, 28);

    const orbOffset = c.spinTimer > 0 ? Math.round(Math.sin(c.spinTimer * 0.6) * 8) : 0;
    ctx.fillStyle = c.activated ? (tick % 12 < 6 ? '#ff3030' : '#3098ff') : '#3070e8';
    ctx.fillRect(sx - 6 + orbOffset, sy - 38, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 3 + orbOffset, sy - 35, 4, 4);
  }

  public drawSignpost(
    ctx: CanvasRenderingContext2D,
    sign: GoalSignpost,
    character: CharacterId,
    camX: number,
    camY: number,
    tick: number
  ) {
    const sx = Math.round(sign.x - camX);
    const sy = Math.round(sign.y - camY);

    ctx.fillStyle = '#707890';
    ctx.fillRect(sx - 2, sy - 24, 4, 24);

    const widthScale = sign.triggered && !sign.settled ? Math.max(0.2, Math.abs(Math.cos(tick * 0.45))) : 1;
    const w = Math.round(32 * widthScale);
    const bx = Math.round(sx - w / 2);
    const by = sy - 54;

    ctx.fillStyle = '#202638';
    ctx.fillRect(bx - 2, by - 2, w + 4, 34);

    if (sign.settled) {
      ctx.fillStyle = '#f8d030';
      ctx.fillRect(bx, by, w, 30);
      const faceColor = character === 'sonic' ? '#1850e0' : character === 'tails' ? '#f08018' : '#d81828';
      ctx.fillStyle = faceColor;
      ctx.fillRect(bx + 4, by + 4, Math.max(4, w - 8), 22);
      ctx.fillStyle = '#f8c090';
      ctx.fillRect(bx + 8, by + 16, Math.max(2, w - 16), 8);
    } else {
      ctx.fillStyle = '#d82828';
      ctx.fillRect(bx, by, w, 30);
      if (w > 10) {
        ctx.fillStyle = '#f8c090';
        ctx.fillRect(bx + 6, by + 6, w - 12, 12);
        ctx.fillStyle = '#502810';
        ctx.fillRect(bx + 4, by + 18, w - 8, 6);
      }
    }
  }

  public drawGiantRing(ctx: CanvasRenderingContext2D, gr: GiantRingEntity, camX: number, camY: number, tick: number) {
    if (gr.collected) return;
    const sx = Math.round(gr.x - camX);
    const sy = Math.round(gr.y - camY);
    const pulse = 1 + Math.sin(tick * 0.12) * 0.08;
    const rw = Math.round((16 + Math.abs(Math.sin(tick * 0.08)) * 12) * pulse);
    const rh = Math.round(32 * pulse);

    ctx.save();
    ctx.strokeStyle = '#ffe830';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rw, rh, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(sx - 2, sy - 2, Math.max(2, rw - 3), Math.max(4, rh - 3), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  public drawBadnik(ctx: CanvasRenderingContext2D, b: BadnikEntity, camX: number, camY: number, tick: number) {
    if (!b.alive) return;
    const sx = Math.round(b.x - camX);
    const sy = Math.round(b.y - camY);
    const dir = b.facing === 'right' ? 1 : -1;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(dir, 1);

    if (b.kind === 'motobug') {
      // Red ladybug shell + wheel
      ctx.fillStyle = '#202638';
      ctx.fillRect(-7, 2, 14, 10);
      ctx.fillStyle = '#e02020';
      ctx.fillRect(-11, -9, 22, 12);
      ctx.fillStyle = '#ff6858';
      ctx.fillRect(-8, -8, 12, 4);
      ctx.fillStyle = '#141824';
      ctx.fillRect(-4, -6, 3, 3);
      ctx.fillRect(2, -4, 3, 3);
      // Eye visor
      ctx.fillStyle = '#f8e030';
      ctx.fillRect(7, -4, 4, 4);
      // Tire
      ctx.fillStyle = '#606878';
      ctx.fillRect(-5, 6, 10, 6);
    } else if (b.kind === 'buzzbomber') {
      const wingY = (tick % 4) < 2 ? -12 : -8;
      ctx.fillStyle = '#b0e8ff';
      ctx.fillRect(-8, wingY, 12, 5);
      ctx.fillStyle = '#f8c818';
      ctx.fillRect(-10, -6, 20, 9);
      ctx.fillStyle = '#182030';
      ctx.fillRect(-5, -6, 4, 9);
      ctx.fillRect(2, -6, 4, 9);
      ctx.fillStyle = '#38b0ff';
      ctx.fillRect(8, -4, 4, 4);
    } else if (b.kind === 'chopper') {
      ctx.fillStyle = '#e82828';
      ctx.fillRect(-9, -8, 18, 16);
      ctx.fillStyle = '#f8d030';
      ctx.fillRect(-4, -12, 8, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -4, 6, 6);
      ctx.fillStyle = '#101420';
      ctx.fillRect(5, -3, 2, 2);
    } else if (b.kind === 'crabmeat') {
      ctx.fillStyle = '#d82020';
      ctx.fillRect(-10, -8, 20, 12);
      ctx.fillStyle = '#f8a820';
      ctx.fillRect(-14, -12, 6, 6);
      ctx.fillRect(8, -12, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-5, -5, 3, 3);
      ctx.fillRect(2, -5, 3, 3);
      const legShift = (tick % 12) < 6 ? 2 : 0;
      ctx.fillStyle = '#a01818';
      ctx.fillRect(-10, 4 + legShift, 4, 6);
      ctx.fillRect(6, 4 + (2 - legShift), 4, 6);
    } else {
      // Orbinaut / Caterkiller
      ctx.fillStyle = '#4060d8';
      ctx.fillRect(-8, -8, 16, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -4, 4, 4);
      // Orbiting spikes
      for (let i = 0; i < 4; i++) {
        const ang = tick * 0.08 + (i * Math.PI) / 2;
        const ox = Math.round(Math.cos(ang) * 16);
        const oy = Math.round(Math.sin(ang) * 16);
        ctx.fillStyle = '#d0d8e8';
        ctx.fillRect(ox - 3, oy - 3, 6, 6);
      }
    }
    ctx.restore();
  }

  public drawBoss(ctx: CanvasRenderingContext2D, boss: BossArena, camX: number, camY: number, tick: number) {
    if (boss.defeated && boss.explodeTimer <= 0) return;
    const sx = Math.round(boss.x - camX);
    const sy = Math.round(boss.y - camY);

    ctx.save();
    // Wrecking ball chain in Green Hill
    if (boss.kind === 'wrecking_ball' && !boss.defeated) {
      const bx = sx + Math.round(Math.sin(boss.ballAngle) * boss.ballLength);
      const by = sy + 14 + Math.round(Math.cos(boss.ballAngle) * boss.ballLength);
      ctx.strokeStyle = '#a0a8b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 12);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Giant checkered wrecking ball
      ctx.fillStyle = '#384054';
      ctx.beginPath();
      ctx.arc(bx, by, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9098b0';
      ctx.fillRect(bx - 6, by - 6, 6, 6);
      ctx.fillRect(bx + 2, by + 2, 6, 6);
    }

    // Eggman inside Eggmobile
    const flash = boss.hitFlash > 0 && tick % 4 < 2;
    // Cockpit glass
    ctx.fillStyle = '#90d8ff';
    ctx.fillRect(sx - 12, sy - 22, 24, 14);
    // Eggman head + mustache
    ctx.fillStyle = '#f8b890';
    ctx.fillRect(sx - 7, sy - 20, 14, 10);
    ctx.fillStyle = '#2040a0';
    ctx.fillRect(sx - 6, sy - 19, 12, 3); // goggles
    ctx.fillStyle = '#703810';
    ctx.fillRect(sx - 10, sy - 13, 20, 3); // mustache

    // Eggmobile hull
    ctx.fillStyle = flash ? '#ffffff' : '#303848';
    ctx.fillRect(sx - 22, sy - 10, 44, 18);
    ctx.fillStyle = flash ? '#ffe080' : '#f0c020';
    ctx.fillRect(sx - 22, sy - 6, 44, 4);
    ctx.fillStyle = '#d82020';
    ctx.fillRect(sx - 18, sy - 10, 36, 4);

    // Thruster flame
    ctx.fillStyle = tick % 4 < 2 ? '#ff8020' : '#ffe840';
    ctx.fillRect(sx - 6, sy + 8, 12, 6);

    ctx.restore();
  }

  public drawCharacter(
    ctx: CanvasRenderingContext2D,
    charId: CharacterId,
    state: PlayerActionState,
    sx: number,
    sy: number,
    facing: 'left' | 'right',
    angle: number,
    animTick: number,
    shield: ShieldType,
    isSuper: boolean,
    invulnFrames: number,
    speedShoes: boolean,
    shieldVisual?: {
      fireDash?: boolean;
      bubbleDrop?: boolean;
      lightningFlash?: boolean;
    }
  ) {
    if (invulnFrames > 0 && Math.floor(invulnFrames / 3) % 2 === 1 && state !== 'hurt') {
      return;
    }

    const bodyPalette = (() => {
      if (isSuper) {
        const pulse = Math.floor(animTick / 4) % 2 === 0;
        return {
          main: pulse ? '#ffe838' : '#fff898',
          highlight: '#ffffff',
          dark: '#d89808',
          skin: '#fcd098',
          shoe: '#e02020',
          eye: '#e02020',
        };
      }
      if (charId === 'tails') {
        return {
          main: '#f08818',
          highlight: '#ffb848',
          dark: '#a84c08',
          skin: '#ffffff',
          shoe: '#d82020',
          eye: '#1858d8',
        };
      }
      if (charId === 'knuckles') {
        return {
          main: '#d81828',
          highlight: '#ff5868',
          dark: '#880814',
          skin: '#f8c090',
          shoe: '#20b030',
          eye: '#5828a8',
        };
      }
      return {
        main: '#1850e0',
        highlight: '#5898ff',
        dark: '#0c2888',
        skin: '#f8c090',
        shoe: '#e02020',
        eye: '#141824',
      };
    })();

    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));

    // Rotate sprite with ground slope / loop angle!
    if (state !== 'jump' && state !== 'roll' && state !== 'spindash' && Math.abs(angle) > 0.04) {
      ctx.rotate(angle);
    }

    if (facing === 'left') {
      ctx.scale(-1, 1);
    }

    const customPlayerImg = this.liveAssets?.playerSprite?.image;
    const isBall = state === 'jump' || state === 'roll' || state === 'spindash';
    if (!isBall && customPlayerImg && customPlayerImg.complete && customPlayerImg.naturalWidth > 0) {
      const ratio = customPlayerImg.naturalWidth / Math.max(1, customPlayerImg.naturalHeight);
      const drawH = 34;
      const drawW = Math.min(44, Math.max(24, Math.round(drawH * ratio)));
      ctx.drawImage(customPlayerImg, -Math.round(drawW / 2), -Math.round(drawH / 2) - 1, drawW, drawH);
    } else if (isBall) {
      const spinFrame = Math.floor(animTick / 2) % 4;
      const offsetY = state === 'spindash' ? 2 : 0;
      ctx.fillStyle = bodyPalette.dark;
      ctx.beginPath();
      ctx.arc(0, offsetY, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bodyPalette.main;
      ctx.beginPath();
      ctx.arc(0, offsetY, 10, 0, Math.PI * 2);
      ctx.fill();

      // Rotating quill notches
      ctx.fillStyle = bodyPalette.highlight;
      const rot = (spinFrame * Math.PI) / 2;
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * Math.PI * 2) / 3;
        ctx.fillRect(Math.round(Math.cos(a) * 6) - 2, Math.round(Math.sin(a) * 6) + offsetY - 2, 4, 4);
      }
    } else {
      // Tails' twin spinning tails!
      if (charId === 'tails') {
        const tailWag = Math.round(Math.sin(animTick * 0.45) * 4);
        ctx.fillStyle = bodyPalette.main;
        ctx.fillRect(-16, 0 + tailWag, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-18, 1 + tailWag, 4, 4);
      }

      // Quills / Hair back spikes
      ctx.fillStyle = bodyPalette.dark;
      ctx.fillRect(-13, -12, 9, 5);
      ctx.fillRect(-15, -6, 10, 5);
      ctx.fillRect(-12, 0, 8, 4);

      // Head
      ctx.fillStyle = bodyPalette.main;
      ctx.fillRect(-8, -16, 16, 14);
      ctx.fillStyle = bodyPalette.highlight;
      ctx.fillRect(-6, -15, 11, 4);

      // Ears
      ctx.fillStyle = bodyPalette.main;
      ctx.fillRect(-4, -19, 4, 4);
      ctx.fillRect(3, -19, 4, 4);

      // Muzzle & Eyes
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -12, 6, 7);
      ctx.fillStyle = bodyPalette.eye;
      ctx.fillRect(5, -10, 2, 4);
      ctx.fillStyle = bodyPalette.skin;
      ctx.fillRect(-1, -7, 10, 5);
      ctx.fillStyle = '#141824';
      ctx.fillRect(8, -8, 3, 2); // nose

      // Torso
      ctx.fillStyle = bodyPalette.main;
      ctx.fillRect(-6, -2, 12, 10);
      ctx.fillStyle = bodyPalette.skin;
      ctx.fillRect(-2, -1, 7, 7);

      // Gloves
      ctx.fillStyle = '#ffffff';
      const armBob = state === 'walk' || state === 'run' ? Math.round(Math.sin(animTick * 0.35) * 3) : 0;
      ctx.fillRect(4 + armBob, 1, 5, 5);

      // Animated Legs + Power Sneakers
      const stride =
        state === 'peelout'
          ? Math.round(Math.sin(animTick * 0.9) * 8)
          : state === 'run' || state === 'walk'
          ? Math.round(Math.sin(animTick * 0.45) * 6)
          : 0;

      // Back leg
      ctx.fillStyle = bodyPalette.dark;
      ctx.fillRect(-4 - stride, 8, 4, 5);
      ctx.fillStyle = bodyPalette.shoe;
      ctx.fillRect(-5 - stride, 12, 8, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3 - stride, 13, 5, 2);

      // Front leg
      ctx.fillStyle = bodyPalette.main;
      ctx.fillRect(1 + stride, 8, 4, 5);
      ctx.fillStyle = bodyPalette.shoe;
      ctx.fillRect(0 + stride, 12, 9, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2 + stride, 13, 6, 2);

      if (speedShoes && (animTick % 4) < 2) {
        ctx.fillStyle = '#ffe838';
        ctx.fillRect(-18, 12, 8, 2);
      }
    }

    ctx.restore();

    // Classic & Elemental Shield Aura Overlay
    if (shield !== 'none' || isSuper) {
      ctx.save();
      const cx = Math.round(sx);
      const cy = Math.round(sy);
      const pulse = 16 + Math.sin(animTick * 0.25) * 1.5;

      if (isSuper) {
        ctx.lineWidth = 1.5;
        ctx.strokeStyle =
          animTick % 6 < 3 ? 'rgba(255, 232, 64, 0.85)' : 'rgba(255, 255, 200, 0.9)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse + 1, 0, Math.PI * 2);
        ctx.stroke();
      } else if (shield === 'flame') {
        if (shieldVisual?.fireDash) {
          // Blazing comet envelope during Fireball Dash
          const dir = facing === 'right' ? 1 : -1;
          ctx.fillStyle = 'rgba(255, 110, 20, 0.45)';
          ctx.beginPath();
          ctx.ellipse(cx - dir * 5, cy, 24, 15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 232, 64, 0.55)';
          ctx.beginPath();
          ctx.ellipse(cx + dir * 2, cy, 15, 11, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255, 96, 24, 0.16)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = animTick % 4 < 2 ? 'rgba(255, 120, 30, 0.92)' : 'rgba(255, 224, 72, 0.92)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.stroke();
        // Orbiting flame tongues
        for (let i = 0; i < 4; i++) {
          const a = animTick * 0.22 + (i * Math.PI) / 2;
          const fx = cx + Math.round(Math.cos(a) * (pulse - 1));
          const fy = cy + Math.round(Math.sin(a) * (pulse - 1));
          ctx.fillStyle = i % 2 === 0 ? '#ffe840' : '#ff6818';
          ctx.fillRect(fx - 2, fy - 2, 4, 4);
        }
      } else if (shield === 'bubble') {
        const rx = shieldVisual?.bubbleDrop ? 13 : pulse;
        const ry = shieldVisual?.bubbleDrop ? 19 : pulse;
        ctx.fillStyle = 'rgba(56, 232, 212, 0.18)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(96, 248, 232, 0.92)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Glossy specular bubble highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(cx - Math.round(rx * 0.45), cy - Math.round(ry * 0.52), 4, 3);
        ctx.fillRect(cx - Math.round(rx * 0.25), cy - Math.round(ry * 0.65), 2, 2);
      } else if (shield === 'lightning') {
        if (shieldVisual?.lightningFlash) {
          ctx.fillStyle = 'rgba(255, 245, 96, 0.35)';
          ctx.beginPath();
          ctx.arc(cx, cy, pulse + 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255, 224, 48, 0.12)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = animTick % 4 < 2 ? 'rgba(255, 240, 64, 0.92)' : 'rgba(112, 248, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.stroke();
        // Crackling electric nodes
        for (let i = 0; i < 3; i++) {
          const a = -animTick * 0.28 + (i * Math.PI * 2) / 3;
          const ex = cx + Math.round(Math.cos(a) * pulse);
          const ey = cy + Math.round(Math.sin(a) * pulse);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ex - 2, ey - 1, 4, 2);
          ctx.fillRect(ex - 1, ey - 2, 2, 4);
        }
      } else {
        ctx.fillStyle = 'rgba(72, 180, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(96, 196, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  public drawStage(
    ctx: CanvasRenderingContext2D,
    stage: SonicStageData,
    camX: number,
    camY: number,
    viewW: number,
    viewH: number,
    tick: number,
    scatteredRings: ScatteredRing[],
    projectiles: ProjectileEntity[],
    rescuedAnimals: RescuedAnimal[],
    character: CharacterId,
    visualOverride?: LiveVisualPatch
  ) {
    this.drawParallaxBackground(ctx, stage.theme, camX, camY, viewW, viewH, tick, visualOverride);

    // Decorative background palm trees in Green Hill
    if (stage.theme === 'green_hill') {
      for (let x = 80; x < stage.widthTiles * 16; x += 260) {
        const sx = x - camX;
        if (sx < -40 || sx > viewW + 40) continue;
        // Find ground top at this x
        const tx = Math.floor(x / 16);
        let groundY = stage.heightTiles * 16;
        for (let ty = 0; ty < stage.heightTiles; ty++) {
          if (stage.tiles[ty]?.[tx]?.kind === 'solid') {
            groundY = ty * 16;
            break;
          }
        }
        this.drawPalmTree(ctx, Math.round(sx), Math.round(groundY - camY), tick);
      }
    }

    // Draw 360-degree Loops behind foreground objects
    for (const loop of stage.loops) {
      if (loop.cx + loop.radius + 32 < camX || loop.cx - loop.radius - 32 > camX + viewW) continue;
      this.drawLoopStructure(ctx, loop, stage.theme, camX, camY);
    }

    // Visible tiles
    const startTx = Math.max(0, Math.floor(camX / 16));
    const endTx = Math.min(stage.widthTiles - 1, Math.ceil((camX + viewW) / 16));
    const startTy = Math.max(0, Math.floor(camY / 16));
    const endTy = Math.min(stage.heightTiles - 1, Math.ceil((camY + viewH) / 16));

    for (let ty = startTy; ty <= endTy; ty++) {
      const row = stage.tiles[ty];
      if (!row) continue;
      for (let tx = startTx; tx <= endTx; tx++) {
        const tile = row[tx];
        this.drawTile(ctx, tile, tx, ty, stage.theme, camX, camY, tick);
        if (
          stage.theme === 'green_hill' &&
          visualOverride?.enhancedGraphics !== false &&
          tile.kind === 'solid' &&
          tile.topDecor &&
          !tile.collapsed &&
          tx % 11 === 4
        ) {
          this.drawGreenHillFlower(ctx, Math.round(tx * 16 + 8 - camX), Math.round(ty * 16 - camY), tick, tx);
        }
      }
    }

    // Moving Platforms
    for (const plat of stage.platforms) {
      const px = Math.round(plat.x - camX);
      const py = Math.round(plat.y - camY);
      if (px + plat.width < -10 || px > viewW + 10) continue;
      ctx.fillStyle = plat.crusher ? '#485068' : plat.accentColor ? '#3b0764' : '#283858';
      ctx.fillRect(px, py, plat.width, plat.height);
      ctx.fillStyle = plat.crusher ? '#d83838' : plat.accentColor || '#58c040';
      ctx.fillRect(px, py, plat.width, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 2, py + 1, plat.width - 4, 1);
    }

    // Checkpoints
    for (const cp of stage.checkpoints) {
      this.drawCheckpoint(ctx, cp, camX, camY, tick);
    }

    // Springs
    for (const sp of stage.springs) {
      this.drawSpring(ctx, sp, camX, camY);
    }

    // Monitors
    for (const m of stage.monitors) {
      this.drawMonitor(ctx, m, camX, camY, tick);
    }

    // Rings
    for (const r of stage.rings) {
      if (r.collected) continue;
      const rx = r.x - camX;
      const ry = r.y - camY;
      if (rx < -16 || rx > viewW + 16 || ry < -16 || ry > viewH + 16) continue;
      this.drawRingHollow(ctx, rx, ry, tick);
    }

    // Scattered rings (blinking before disappearing)
    for (const sr of scatteredRings) {
      if (sr.life > sr.maxLife * 0.65 && Math.floor(sr.life / 3) % 2 === 0) continue;
      this.drawRingHollow(ctx, sr.x - camX, sr.y - camY, tick + Math.floor(sr.x));
    }

    // Giant Special Ring
    if (stage.giantRing) {
      this.drawGiantRing(ctx, stage.giantRing, camX, camY, tick);
    }

    // Goal Signpost
    if (stage.signpost) {
      this.drawSignpost(ctx, stage.signpost, character, camX, camY, tick);
    }

    // Badniks
    for (const b of stage.badniks) {
      this.drawBadnik(ctx, b, camX, camY, tick);
    }

    // Rescued Animals
    for (const a of rescuedAnimals) {
      const ax = Math.round(a.x - camX);
      const ay = Math.round(a.y - camY);
      ctx.fillStyle = a.kind === 'flicky' ? '#3898ff' : a.kind === 'ricky' ? '#d88830' : '#ff80b8';
      ctx.fillRect(ax - 4, ay - 6, 8, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ax - 2, ay - 2, 5, 3);
      ctx.fillStyle = '#ffd820';
      ctx.fillRect(ax + 3, ay - 4, 3, 2);
    }

    // Projectiles
    for (const pr of projectiles) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(pr.x - camX - 3), Math.round(pr.y - camY - 3), 6, 6);
      ctx.fillStyle = pr.color;
      ctx.fillRect(Math.round(pr.x - camX - 2), Math.round(pr.y - camY - 2), 4, 4);
    }

    // Boss
    if (stage.boss && stage.boss.active) {
      this.drawBoss(ctx, stage.boss, camX, camY, tick);
    }

    // Water Level Overlay + Caustic Light Rays
    if (stage.waterLevelY !== null) {
      const wy = Math.round(stage.waterLevelY - camY);
      if (wy < viewH) {
        const topY = Math.max(0, wy);
        ctx.fillStyle = 'rgba(28, 130, 240, 0.35)';
        ctx.fillRect(0, topY, viewW, viewH - topY);
        if (visualOverride?.enhancedGraphics !== false) {
          ctx.fillStyle = 'rgba(130, 230, 255, 0.14)';
          for (let rx = -24; rx < viewW + 24; rx += 56) {
            const beamX = rx - ((Math.floor(camX * 0.45) + Math.floor(tick * 0.4)) % 56);
            ctx.fillRect(beamX, topY, 14, viewH - topY);
          }
        }
        ctx.fillStyle = 'rgba(150, 235, 255, 0.78)';
        ctx.fillRect(0, wy, viewW, 2);
      }
    }

    // Optional live banner/emblem SVG or image overlay
    if (this.liveAssets?.bannerImage?.image) {
      const bImg = this.liveAssets.bannerImage.image;
      if (bImg.complete && bImg.naturalWidth > 0) {
        const maxW = 72;
        const maxH = 28;
        const scale = Math.min(maxW / bImg.naturalWidth, maxH / bImg.naturalHeight, 1);
        const w = Math.max(16, Math.round(bImg.naturalWidth * scale));
        const h = Math.max(12, Math.round(bImg.naturalHeight * scale));
        ctx.drawImage(bImg, viewW - w - 8, 8, w, h);
      }
    }
  }
}
