/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SonicParticleType =
  | 'ring_sparkle'
  | 'spindash_dust'
  | 'badnik_explosion'
  | 'invincible_star'
  | 'super_spark'
  | 'water_splash'
  | 'bubble'
  | 'snow_flake'
  | 'score_text'
  | 'debris';

export interface SonicParticle {
  type: SonicParticleType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color?: string;
  secondaryColor?: string;
  text?: string;
}

/**
 * Sonic Particle System (adapted from Super Mario TypeScript ParticleSystem)
 */
export class ParticleSystem {
  public particles: SonicParticle[] = [];

  public clear() {
    this.particles = [];
  }

  public update() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life++;
      p.x += p.vx;
      p.y += p.vy;

      if (p.type === 'debris' || p.type === 'water_splash') {
        p.vy += 0.22;
      } else if (p.type === 'spindash_dust') {
        p.vx *= 0.92;
        p.vy -= 0.03;
      } else if (p.type === 'bubble') {
        p.vx = Math.sin(p.life * 0.14) * 0.25;
      } else if (p.type === 'score_text') {
        p.vy *= 0.95;
      }

      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
  }

  public emitRingSparkle(
    x: number,
    y: number,
    color: string = '#fff468',
    scale: number = 1
  ) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    const count = safeScale > 1.3 ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = (1.1 + Math.random() * 1.3) * (0.85 + safeScale * 0.25);
      this.particles.push({
        type: 'ring_sparkle',
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: Math.round((16 + Math.floor(Math.random() * 6)) * (safeScale > 1.4 ? 1.25 : 1)),
        size: Math.max(2, Math.round(3 * safeScale)),
        color: i % 2 === 0 ? color : '#ffffff',
      });
    }
  }

  public emitJumpDust(
    x: number,
    y: number,
    color: string = '#e8ecf8',
    scale: number = 1
  ) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    const count = safeScale > 1.3 ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const spread = (i / Math.max(1, count - 1) - 0.5) * 2.8;
      this.particles.push({
        type: 'spindash_dust',
        x: x + spread * 4,
        y: y + 10,
        vx: spread * (0.9 + safeScale * 0.25),
        vy: -0.4 - Math.random() * 0.9,
        life: 0,
        maxLife: Math.round(14 + Math.random() * 6),
        size: Math.max(2, Math.round((3 + Math.random() * 2) * safeScale)),
        color: i % 2 === 0 ? color : '#ffffff',
      });
    }
  }

  public emitSpinDashDust(
    x: number,
    y: number,
    facing: 'left' | 'right',
    count: number = 2,
    color: string = '#e8ecf8',
    scale: number = 1
  ) {
    const dir = facing === 'right' ? -1 : 1;
    const safeScale = Math.max(0.5, Math.min(4, scale));
    for (let i = 0; i < count; i++) {
      this.particles.push({
        type: 'spindash_dust',
        x: x + dir * (4 + Math.random() * 6),
        y: y - 2 - Math.random() * 4,
        vx: dir * (1.1 + Math.random() * 1.6),
        vy: -0.35 - Math.random() * 0.65,
        life: 0,
        maxLife: 14 + Math.floor(Math.random() * 6),
        size: Math.max(2, Math.round((4 + Math.floor(Math.random() * 3)) * safeScale)),
        color,
      });
    }
  }

  public emitBadnikExplosion(x: number, y: number, isBoss: boolean = false) {
    const puffs = isBoss ? 10 : 6;
    for (let i = 0; i < puffs; i++) {
      const angle = (Math.PI * 2 * i) / puffs + Math.random() * 0.3;
      const spd = (isBoss ? 1.8 : 1.1) + Math.random() * 1.4;
      this.particles.push({
        type: 'badnik_explosion',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.25,
        life: 0,
        maxLife: isBoss ? 26 : 18,
        size: isBoss ? 9 : 6,
        color: i % 2 === 0 ? '#ffd848' : '#fcfcfc',
        secondaryColor: '#ff7020',
      });
    }
  }

  public emitInvincibleStar(x: number, y: number, isSuper: boolean = false) {
    this.particles.push({
      type: isSuper ? 'super_spark' : 'invincible_star',
      x: x + (Math.random() - 0.5) * 22,
      y: y + (Math.random() - 0.5) * 24,
      vx: (Math.random() - 0.5) * 0.8,
      vy: (Math.random() - 0.5) * 0.8 - 0.2,
      life: 0,
      maxLife: 16,
      size: 3,
      color: isSuper ? '#ffe858' : '#b8f0ff',
    });
  }

  public emitWaterSplash(x: number, y: number) {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        type: 'water_splash',
        x: x + (Math.random() - 0.5) * 10,
        y,
        vx: (Math.random() - 0.5) * 2.6,
        vy: -1.8 - Math.random() * 2.0,
        life: 0,
        maxLife: 24,
        size: 3,
        color: i % 2 === 0 ? '#78e0ff' : '#ffffff',
      });
    }
  }

  public emitBubble(x: number, y: number, size: number = 4) {
    this.particles.push({
      type: 'bubble',
      x,
      y,
      vx: 0,
      vy: -0.65,
      life: 0,
      maxLife: 70,
      size,
    });
  }

  public emitDebris(x: number, y: number, color: string = '#8894a8') {
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        type: 'debris',
        x,
        y,
        vx: (Math.random() - 0.5) * 3.0,
        vy: -1.6 - Math.random() * 2.0,
        life: 0,
        maxLife: 28,
        size: 4,
        color,
      });
    }
  }

  public emitFireBurst(x: number, y: number, dir: number, scale: number = 1) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    for (let i = 0; i < 12; i++) {
      const spreadY = (Math.random() - 0.5) * 2.6;
      const spdX = -dir * (1.2 + Math.random() * 2.6);
      this.particles.push({
        type: 'badnik_explosion',
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 10,
        vx: spdX,
        vy: spreadY,
        life: 0,
        maxLife: 16 + Math.floor(Math.random() * 6),
        size: Math.max(3, Math.round((4 + Math.random() * 3) * safeScale)),
        color: i % 2 === 0 ? '#ffe840' : '#ff7020',
        secondaryColor: '#ff3010',
      });
    }
  }

  public emitFireTrail(x: number, y: number, scale: number = 1) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    this.particles.push({
      type: 'badnik_explosion',
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 0.6,
      vy: -0.2 - Math.random() * 0.4,
      life: 0,
      maxLife: 11,
      size: Math.max(3, Math.round(4 * safeScale)),
      color: '#ff9820',
      secondaryColor: '#ff3010',
    });
  }

  public emitBubbleBurst(x: number, y: number, scale: number = 1) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const spd = 1.4 + Math.random() * 1.5;
      this.particles.push({
        type: 'water_splash',
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 0.8,
        life: 0,
        maxLife: 22,
        size: Math.max(2, Math.round((i % 2 === 0 ? 4 : 3) * safeScale)),
        color: i % 2 === 0 ? '#40f0e0' : '#ffffff',
      });
    }
  }

  public emitLightningSparks(x: number, y: number, scale: number = 1) {
    const safeScale = Math.max(0.5, Math.min(4, scale));
    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.25;
      const spd = 1.8 + Math.random() * 1.6;
      this.particles.push({
        type: 'super_spark',
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0,
        maxLife: 16,
        size: Math.max(2, Math.round(3.5 * safeScale)),
        color: i % 2 === 0 ? '#ffe838' : '#70f8ff',
      });
    }
  }

  public emitScoreText(text: string, x: number, y: number, color: string = '#ffffff') {
    this.particles.push({
      type: 'score_text',
      x,
      y,
      vx: 0,
      vy: -0.9,
      life: 0,
      maxLife: 34,
      size: 8,
      text,
      color,
    });
  }

  public render(ctx: CanvasRenderingContext2D, camX: number, camY: number, viewW: number, viewH: number) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const sx = Math.round(p.x - camX);
      const sy = Math.round(p.y - camY);
      if (sx < -24 || sx > viewW + 24 || sy < -24 || sy > viewH + 24) continue;

      const t = p.life / p.maxLife;
      const alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;

      if (p.type === 'ring_sparkle' || p.type === 'invincible_star' || p.type === 'super_spark') {
        const arm = p.life % 4 < 2 ? p.size + 1 : p.size;
        ctx.fillStyle = p.color || '#fff468';
        ctx.fillRect(sx - arm, sy, arm * 2 + 1, 1);
        ctx.fillRect(sx, sy - arm, 1, arm * 2 + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 1, 1);
      } else if (p.type === 'spindash_dust') {
        const sz = Math.max(2, Math.round(p.size * (1 - t * 0.4)));
        ctx.fillStyle = '#9aa8c4';
        ctx.fillRect(sx - sz, sy - sz, sz * 2, sz * 2);
        ctx.fillStyle = p.color || '#ffffff';
        ctx.fillRect(sx - sz + 1, sy - sz + 1, Math.max(1, sz * 2 - 2), Math.max(1, sz * 2 - 2));
      } else if (p.type === 'badnik_explosion') {
        const radius = Math.round(p.size * (1 + t * 0.8));
        ctx.fillStyle = t < 0.35 ? (p.secondaryColor || '#ff7020') : (p.color || '#fcfcfc');
        ctx.fillRect(sx - radius, sy - radius / 2, radius * 2, radius);
        ctx.fillRect(sx - radius / 2, sy - radius, radius, radius * 2);
        if (t < 0.5) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(sx - 2, sy - 2, 4, 4);
        }
      } else if (p.type === 'bubble') {
        const sz = p.size;
        ctx.strokeStyle = '#9ceeff';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, sz, sz);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx + 1, sy + 1, 1, 1);
      } else if (p.type === 'score_text' && p.text) {
        ctx.font = '7px "Press Start 2P", monospace';
        ctx.fillStyle = '#090d16';
        ctx.fillText(p.text, sx + 1, sy + 1);
        ctx.fillStyle = p.color || '#fff868';
        ctx.fillText(p.text, sx, sy);
      } else {
        ctx.fillStyle = p.color || '#ffffff';
        ctx.fillRect(sx - 1, sy - 1, p.size, p.size);
      }

      ctx.restore();
    }
  }
}
