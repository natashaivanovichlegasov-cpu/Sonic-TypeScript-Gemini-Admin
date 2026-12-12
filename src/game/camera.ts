/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CameraConfig {
  viewportWidth: number;
  viewportHeight: number;
  characterWidth: number;
  characterHeight: number;
  deadzoneLeft: number;
  deadzoneRight: number;
  verticalDeadzone: number;
  baseLerpX: number;
  maxLerpX: number;
  lerpY: number;
}

/**
 * 2D Sonic Camera System (adapted from Super Mario TypeScript CameraSystem)
 * Includes horizontal speed look-ahead/border clamp, vertical 32px deadzone, and screen shake.
 */
export class CameraSystem {
  public x: number = 0;
  public y: number = 0;
  public targetX: number = 0;
  public targetY: number = 0;
  public renderX: number = 0;
  public renderY: number = 0;
  public shakeTimer: number = 0;
  public shakeIntensity: number = 0;
  private lookAheadOffset: number = 0;
  private readonly config: CameraConfig;

  constructor(config?: Partial<CameraConfig>) {
    const viewportWidth = config?.viewportWidth ?? 400;
    const viewportHeight = config?.viewportHeight ?? 224;
    const characterWidth = config?.characterWidth ?? 24;
    const characterHeight = config?.characterHeight ?? 32;
    const centerScreenX = (viewportWidth - characterWidth) / 2;

    this.config = {
      viewportWidth,
      viewportHeight,
      characterWidth,
      characterHeight,
      deadzoneLeft: config?.deadzoneLeft ?? centerScreenX - 16,
      deadzoneRight: config?.deadzoneRight ?? centerScreenX + 16,
      verticalDeadzone: config?.verticalDeadzone ?? 32,
      baseLerpX: config?.baseLerpX ?? 0.16,
      maxLerpX: config?.maxLerpX ?? 0.42,
      lerpY: config?.lerpY ?? 0.15,
    };
  }

  public setViewport(width: number, height: number) {
    this.config.viewportWidth = width;
    this.config.viewportHeight = height;
    const centerScreenX = (width - this.config.characterWidth) / 2;
    this.config.deadzoneLeft = centerScreenX - 16;
    this.config.deadzoneRight = centerScreenX + 16;
  }

  public triggerShake(intensity: number = 4, frames: number = 14) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, frames);
  }

  public snapTo(
    desiredX: number,
    desiredY: number,
    levelWidthPx: number,
    levelHeightPx: number,
    bounds?: { minX?: number; maxX?: number }
  ) {
    const boundMin = Math.max(0, bounds?.minX ?? 0);
    const boundMax = Math.min(levelWidthPx, bounds?.maxX ?? levelWidthPx);
    const minCamX = boundMin;
    const maxCamX = Math.max(minCamX, boundMax - this.config.viewportWidth);
    const maxCamY = Math.max(0, levelHeightPx - this.config.viewportHeight);

    this.x = Math.max(minCamX, Math.min(maxCamX, desiredX));
    this.y = Math.max(0, Math.min(maxCamY, desiredY));
    this.targetX = this.x;
    this.targetY = this.y;
    this.lookAheadOffset = 0;
    this.renderX = Math.round(this.x);
    this.renderY = Math.round(this.y);
  }

  public centerOn(
    playerX: number,
    playerY: number,
    levelWidthPx: number,
    levelHeightPx: number,
    bounds?: { minX?: number; maxX?: number }
  ) {
    const cx = playerX - (this.config.viewportWidth - this.config.characterWidth) / 2;
    const cy = playerY - this.config.viewportHeight * 0.52;
    this.snapTo(cx, cy, levelWidthPx, levelHeightPx, bounds);
  }

  public follow(
    playerX: number,
    playerY: number,
    vx: number,
    vy: number,
    grounded: boolean,
    levelWidthPx: number,
    levelHeightPx: number,
    bounds?: { minX?: number; maxX?: number }
  ) {
    const boundMin = Math.max(0, bounds?.minX ?? 0);
    const boundMax = Math.min(levelWidthPx, bounds?.maxX ?? levelWidthPx);
    const minCamX = boundMin;
    const maxCamX = Math.max(minCamX, boundMax - this.config.viewportWidth);
    const maxCamY = Math.max(0, levelHeightPx - this.config.viewportHeight);

    // Subtle Sonic speed look-ahead when cruising fast
    const desiredLookAhead = Math.abs(vx) > 4.5 ? Math.sign(vx) * 28 : 0;
    this.lookAheadOffset += (desiredLookAhead - this.lookAheadOffset) * 0.08;

    const effectiveX = playerX + this.lookAheadOffset;
    const relativeScreenX = effectiveX - this.targetX;

    if (relativeScreenX > this.config.deadzoneRight) {
      this.targetX = effectiveX - this.config.deadzoneRight;
    } else if (relativeScreenX < this.config.deadzoneLeft) {
      this.targetX = effectiveX - this.config.deadzoneLeft;
    }
    this.targetX = Math.max(minCamX, Math.min(maxCamX, this.targetX));

    const speedRatio = Math.min(1, Math.abs(vx) / 10);
    const lerpX = this.config.baseLerpX + (this.config.maxLerpX - this.config.baseLerpX) * speedRatio;
    this.x += (this.targetX - this.x) * lerpX;

    // Hard safety clamp so Sonic never leaves the viewport even at spindash speed
    const minCamForPlayer = playerX - (this.config.viewportWidth - 68);
    const maxCamForPlayer = playerX - 48;
    if (this.x < minCamForPlayer) this.x = minCamForPlayer;
    if (this.x > maxCamForPlayer) this.x = maxCamForPlayer;
    this.x = Math.max(minCamX, Math.min(maxCamX, this.x));

    // Vertical Sonic Genesis deadzone tracking
    const idealCenterY = this.config.viewportHeight * 0.54;
    const playerScreenY = playerY - this.targetY;
    if (grounded) {
      // Smoothly lock Y toward focal line when grounded
      this.targetY = playerY - idealCenterY;
    } else {
      if (playerScreenY < idealCenterY - this.config.verticalDeadzone) {
        this.targetY = playerY - (idealCenterY - this.config.verticalDeadzone);
      } else if (playerScreenY > idealCenterY + this.config.verticalDeadzone) {
        this.targetY = playerY - (idealCenterY + this.config.verticalDeadzone);
      }
    }
    this.targetY = Math.max(0, Math.min(maxCamY, this.targetY));
    const verticalLerp = Math.abs(vy) > 6 ? 0.28 : this.config.lerpY;
    this.y += (this.targetY - this.y) * verticalLerp;
    this.y = Math.max(0, Math.min(maxCamY, this.y));

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer--;
      const mag = this.shakeIntensity * (this.shakeTimer / 14);
      shakeX = (Math.random() - 0.5) * mag * 2;
      shakeY = (Math.random() - 0.5) * mag * 2;
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    this.renderX = Math.round(this.x + shakeX);
    this.renderY = Math.round(this.y + shakeY);
  }
}
