/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { HydratedAudioAsset } from './liveAssets.ts';
import { CustomMidiBgm, MidiBgmNote, midiNoteToFreq } from './midiBgm.ts';
import { getSonicRepoMidi, SonicMidiTrack } from './midiRepo.ts';
import {
  buildSnesDspBus,
  classifySnesInstrument,
  getSnesInstrumentSpec,
  SnesDspBusNodes,
  SnesEchoMode,
  SnesWavetableBank,
} from './snesDsp.ts';

export type SonicMusicTrack =
  | 'none'
  | 'title'
  | 'green_hill'
  | 'marble'
  | 'ice_cap'
  | 'star_light'
  | 'boss'
  | 'invincible'
  | 'super_sonic'
  | 'act_clear'
  | 'credits';

const N: Record<string, number> = {
  REST: 0,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  Ds3: 155.56,
  E3: 164.81,
  F3: 174.61,
  Fs3: 185.0,
  G3: 196.0,
  Gs3: 207.65,
  A3: 220.0,
  As3: 233.08,
  B3: 246.94,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  Ds4: 311.13,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  Gs4: 415.3,
  A4: 440.0,
  As4: 466.16,
  B4: 493.88,
  C5: 523.25,
  Cs5: 554.37,
  D5: 587.33,
  Ds5: 622.25,
  E5: 659.25,
  F5: 698.46,
  Fs5: 739.99,
  G5: 783.99,
  Gs5: 830.61,
  A5: 880.0,
  As5: 932.33,
  B5: 987.77,
  C6: 1046.5,
  D6: 1174.66,
  E6: 1318.51,
};

/**
 * Sega Genesis YM2612 FM + SN76489 PSG + S-DSP MIDI Sound Engine
 * Adapted from Super Mario TypeScript's SoundEngine.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicBusGain: AudioNode | null = null;
  private snesWavetableBank: SnesWavetableBank | null = null;
  private snesDspBus: SnesDspBusNodes | null = null;
  private snesEchoMode: SnesEchoMode = 'classic';
  private noiseBuffer: AudioBuffer | null = null;

  public isMuted: boolean = false;
  public volume: number = 0.65;
  public musicEnabled: boolean = true;
  public sfxEnabled: boolean = true;
  public currentTrack: SonicMusicTrack = 'none';
  public musicPaused: boolean = false;
  private tempoMultiplier: number = 1.0;

  private musicTimer: number | null = null;
  private midiTimer: number | null = null;
  private activeMidi: CustomMidiBgm | null = null;
  private midiStartTime: number = 0;
  private midiLoopNum: number = 0;
  private midiNextIdx: number = 0;
  private activeVoiceStops: Set<() => void> = new Set();

  private currentScore: Array<[number, number]> = [];
  private currentBass: Array<[number, number]> = [];
  private musicStep: number = 0;
  private ringPanToggle: boolean = false;
  private liveAudios: Map<string, HydratedAudioAsset> = new Map();
  private activeLiveMusicAudio: HTMLAudioElement | null = null;

  private init() {
    if (this.ctx) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.setValueAtTime(0.45, this.ctx.currentTime);
      this.musicGain.connect(this.masterGain);

      try {
        this.snesWavetableBank = new SnesWavetableBank(this.ctx);
        this.snesDspBus = buildSnesDspBus(this.ctx, this.musicGain, this.snesEchoMode);
        this.musicBusGain = this.snesDspBus ? this.snesDspBus.dryInput : this.musicGain;
      } catch {
        this.musicBusGain = this.musicGain;
      }
    } catch {
      // AudioContext unavailable
    }
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.5));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.musicEnabled && !this.musicPaused && this.currentTrack !== 'none') {
            if (this.activeMidi && this.midiTimer === null) {
              this.startMidiScheduler();
            } else if (this.currentScore.length > 0 && this.musicTimer === null) {
              this.playNextFmSlice();
            }
          }
        })
        .catch(() => {});
    }
  }

  public setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (this.activeLiveMusicAudio) {
      this.activeLiveMusicAudio.volume = this.isMuted ? 0 : this.volume * 0.6;
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (this.activeLiveMusicAudio) {
      this.activeLiveMusicAudio.volume = this.isMuted ? 0 : this.volume * 0.6;
    }
    return this.isMuted;
  }

  public setLiveAudioAssets(audios: Map<string, HydratedAudioAsset>) {
    if (this.activeLiveMusicAudio) {
      try {
        this.activeLiveMusicAudio.pause();
        this.activeLiveMusicAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeLiveMusicAudio = null;
    }
    this.liveAudios = audios;
    if (this.musicEnabled && !this.musicPaused && this.currentTrack !== 'none') {
      this.playMusic(this.currentTrack, true);
    }
  }

  private findLiveAudio(keywords: string[]): HydratedAudioAsset | null {
    for (const [path, asset] of this.liveAudios.entries()) {
      const mime = asset.mimeType.toLowerCase();
      if (mime.includes('midi') || path.toLowerCase().endsWith('.mid')) continue;
      const lower = path.toLowerCase();
      if (keywords.some(kw => lower.includes(kw))) {
        return asset;
      }
    }
    return null;
  }

  private tryPlayLiveSfx(keywords: string[]): boolean {
    const asset = this.findLiveAudio(keywords);
    if (!asset) return false;
    try {
      const inst = asset.audio.cloneNode(true) as HTMLAudioElement;
      inst.volume = this.isMuted ? 0 : Math.min(1, this.volume * 0.85);
      void inst.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  public setTempoMultiplier(mult: number) {
    this.tempoMultiplier = Math.max(0.75, Math.min(1.6, mult));
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusicSequence();
    } else if (this.currentTrack !== 'none') {
      this.playMusic(this.currentTrack, true);
    }
  }

  public setPaused(paused: boolean) {
    this.musicPaused = paused;
    if (paused) {
      this.stopMusicSequence();
    } else if (this.musicEnabled && this.currentTrack !== 'none') {
      this.playMusic(this.currentTrack, true);
    }
  }

  private stopMusicSequence() {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.midiTimer !== null) {
      window.clearInterval(this.midiTimer);
      this.midiTimer = null;
    }
    this.activeVoiceStops.forEach(stop => {
      try {
        stop();
      } catch {
        // ignore
      }
    });
    this.activeVoiceStops.clear();
    if (this.activeLiveMusicAudio) {
      try {
        this.activeLiveMusicAudio.pause();
        this.activeLiveMusicAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeLiveMusicAudio = null;
    }
  }

  // --- AUTHENTIC SONIC GENESIS FM / PSG SOUND EFFECTS ---

  public playRing() {
    if (!this.sfxEnabled || this.isMuted) return;
    if (this.tryPlayLiveSfx(['ring', 'anel'])) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    this.ringPanToggle = !this.ringPanToggle;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    let dest: AudioNode = this.sfxGain;

    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(this.ringPanToggle ? -0.45 : 0.45, now);
      panner.connect(this.sfxGain);
      dest = panner;
    }

    // Classic B5 -> E6 sparkling bell chime
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(987.77, now);
    osc.frequency.setValueAtTime(1318.51, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    // Subtle FM harmonic shimmer
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(1975.5, now);
    modGain.gain.setValueAtTime(360, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + 0.25);
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    mod.start(now);
    osc.stop(now + 0.35);
    mod.stop(now + 0.35);
  }

  public playJump() {
    if (!this.sfxEnabled || this.isMuted) return;
    if (this.tryPlayLiveSfx(['jump', 'pulo'])) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playSpinDashCharge(chargeLevel: number = 0) {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const baseFreq = 220 + Math.min(8, chargeLevel) * 58;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.45, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playSpinDashRelease() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.24);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSkid() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const buf = this.getNoiseBuffer();
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.Q.setValueAtTime(3.2, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.15);
  }

  public playSpring() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.09);
    osc.frequency.linearRampToValueAtTime(520, now + 0.16);
    osc.frequency.linearRampToValueAtTime(980, now + 0.24);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  public playBadnikPop() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);

    const buf = this.getNoiseBuffer();
    if (buf) {
      const n = this.ctx.createBufferSource();
      n.buffer = buf;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      n.connect(ng);
      ng.connect(this.sfxGain);
      n.start(now);
      n.stop(now + 0.13);
    }
  }

  public playRingScatter() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.032;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180 + (i % 2) * 320, t);
      osc.frequency.exponentialRampToValueAtTime(720, t + 0.12);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  public playHurt() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  public playShield() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const freqs = [330, 440, 587, 784];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.04;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playFireDash() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const buf = this.getNoiseBuffer();
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(950, now);
      bp.frequency.exponentialRampToValueAtTime(320, now + 0.22);
      bp.Q.setValueAtTime(1.8, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.25);
    }
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.2);
    og.gain.setValueAtTime(0.16, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playBubbleBounce(isRebound: boolean = true) {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    if (isRebound) {
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.11);
    }
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playLightningJump() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [520, 880, 1240].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.028;
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.06);
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  public playCheckpoint() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.05;
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playSignpost() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'square';
      osc.frequency.setValueAtTime(340 + (i % 3) * 180, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.065);
    }
  }

  public playBossHit() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playExtraLife() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [N.E5, N.G5, N.E6, N.C6, N.D6, N.G6 || 1567.98];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.09;
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public playSuperTransform() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = now + idx * 0.055;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playDrownBeep() {
    if (!this.sfxEnabled || this.isMuted) return;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  // --- BACKGROUND MUSIC (MIDI + GENESIS FM SYNTHESIS) ---

  public playMusic(track: SonicMusicTrack, forceRestart: boolean = false) {
    if (
      !forceRestart &&
      this.currentTrack === track &&
      (this.musicTimer !== null || this.midiTimer !== null || this.activeLiveMusicAudio !== null)
    ) {
      return;
    }
    this.currentTrack = track;
    this.stopMusicSequence();
    this.activeMidi = null;

    if (track === 'none' || !this.musicEnabled || this.musicPaused) return;

    const liveMusic = this.findLiveAudio([track, 'bgm', 'music', 'theme']);
    if (liveMusic) {
      try {
        const audio = liveMusic.audio;
        audio.loop = track !== 'act_clear';
        audio.currentTime = 0;
        audio.volume = this.isMuted ? 0 : this.volume * 0.6;
        this.activeLiveMusicAudio = audio;
        void audio.play().catch(() => {});
        return;
      } catch {
        this.activeLiveMusicAudio = null;
      }
    }

    this.resume();

    // Check if an authentic repository MIDI exists (Ice Cap Zone, Starman, Credits, Bonus!)
    const midiMap: Partial<Record<SonicMusicTrack, SonicMidiTrack>> = {
      ice_cap: 'ice_cap',
      invincible: 'starman',
      credits: 'credits',
    };
    const mappedMidi = midiMap[track];
    if (mappedMidi) {
      const parsed = getSonicRepoMidi(mappedMidi);
      if (parsed && parsed.notes.length > 0) {
        this.activeMidi = parsed;
        this.startMidiScheduler();
        return;
      }
    }

    switch (track) {
      case 'title':
        this.initTitleMusic();
        break;
      case 'green_hill':
        this.initGreenHillMusic();
        break;
      case 'marble':
        this.initMarbleMusic();
        break;
      case 'ice_cap':
        this.initIceCapFallbackMusic();
        break;
      case 'star_light':
        this.initStarLightMusic();
        break;
      case 'boss':
        this.initBossMusic();
        break;
      case 'invincible':
      case 'super_sonic':
        this.initSuperSonicMusic();
        break;
      case 'act_clear':
        this.initActClearMusic();
        break;
      case 'credits':
        this.initTitleMusic();
        break;
    }
  }

  private initTitleMusic() {
    const E = 0.15;
    const Q = 0.30;
    this.currentScore = [
      [N.C5, E], [N.E5, E], [N.G5, Q], [N.A5, E], [N.G5, E], [N.E5, Q],
      [N.F5, E], [N.A5, E], [N.G5, Q], [N.E5, E], [N.D5, E], [N.C5, Q],
      [N.D5, E], [N.E5, E], [N.G5, Q], [N.B5, E], [N.A5, E], [N.G5, Q],
      [N.C6, Q], [N.G5, Q], [N.E5, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.C3, Q], [N.G3, Q], [N.E3, Q], [N.C3, Q],
      [N.F3, Q], [N.C4, Q], [N.G3, Q], [N.C3, Q],
      [N.G2, Q], [N.D3, Q], [N.G3, Q], [N.B2, Q],
      [N.C3, Q], [N.G3, Q], [N.C3, Q], [N.REST, Q],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initGreenHillMusic() {
    // Upbeat sunny calypso-pop Sonic groove (inspired by Green Hill Zone)
    const S = 0.13;
    const Q = 0.26;
    const H = 0.39;
    this.currentScore = [
      [N.C5, S], [N.A4, S], [N.C5, S], [N.B4, S], [N.C5, S], [N.B4, S], [N.G4, Q],
      [N.A4, S], [N.E5, S], [N.D5, S], [N.C5, S], [N.B4, S], [N.C5, S], [N.B4, S], [N.G4, Q],
      [N.C5, S], [N.A4, S], [N.C5, S], [N.B4, S], [N.C5, S], [N.B4, S], [N.G4, Q],
      [N.A4, S], [N.F4, S], [N.A4, S], [N.G4, H],
      [N.E5, S], [N.D5, S], [N.C5, S], [N.D5, S], [N.E5, Q], [N.G5, Q],
      [N.F5, S], [N.E5, S], [N.D5, S], [N.C5, S], [N.D5, Q], [N.B4, Q],
    ];
    this.currentBass = [
      [N.C3, S], [N.C4, S], [N.G3, S], [N.C3, S], [N.E3, S], [N.G3, S], [N.C3, Q],
      [N.F3, S], [N.C4, S], [N.A3, S], [N.F3, S], [N.G3, S], [N.D4, S], [N.B3, S], [N.G3, Q],
      [N.C3, S], [N.C4, S], [N.G3, S], [N.C3, S], [N.E3, S], [N.G3, S], [N.C3, Q],
      [N.F3, S], [N.C4, S], [N.F3, S], [N.G3, H],
      [N.A2, S], [N.E3, S], [N.A3, S], [N.E3, S], [N.G3, Q], [N.E3, Q],
      [N.F3, S], [N.C4, S], [N.G3, S], [N.D4, S], [N.G2, Q], [N.G3, Q],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initMarbleMusic() {
    const E = 0.16;
    const Q = 0.32;
    this.currentScore = [
      [N.D4, E], [N.F4, E], [N.A4, E], [N.C5, E], [N.B4, Q], [N.A4, Q],
      [N.G4, E], [N.As4, E], [N.D5, E], [N.C5, E], [N.A4, Q], [N.F4, Q],
      [N.E4, E], [N.G4, E], [N.As4, E], [N.A4, E], [N.G4, Q], [N.E4, Q],
      [N.D4, Q], [N.A4, E], [N.F4, E], [N.D4, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.D3, Q], [N.A3, Q], [N.D3, Q], [N.F3, Q],
      [N.G3, Q], [N.D3, Q], [N.F3, Q], [N.C3, Q],
      [N.E3, Q], [N.As3, Q], [N.A3, Q], [N.E3, Q],
      [N.D3, Q], [N.A2, Q], [N.D3, Q], [N.REST, Q],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initIceCapFallbackMusic() {
    const S = 0.13;
    const Q = 0.26;
    this.currentScore = [
      [N.E5, S], [N.G5, S], [N.B5, S], [N.G5, S], [N.Fs5, Q], [N.D5, Q],
      [N.E5, S], [N.G5, S], [N.A5, S], [N.G5, S], [N.E5, Q], [N.B4, Q],
      [N.C5, S], [N.E5, S], [N.G5, S], [N.E5, S], [N.D5, Q], [N.B4, Q],
    ];
    this.currentBass = [
      [N.E3, Q], [N.B3, Q], [N.D3, Q], [N.A3, Q],
      [N.E3, Q], [N.B3, Q], [N.E3, Q], [N.G3, Q],
      [N.C3, Q], [N.G3, Q], [N.G2, Q], [N.D3, Q],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initStarLightMusic() {
    const E = 0.14;
    const Q = 0.28;
    this.currentScore = [
      [N.G5, E], [N.E5, E], [N.C5, E], [N.E5, E], [N.G5, Q], [N.A5, Q],
      [N.F5, E], [N.D5, E], [N.B4, E], [N.D5, E], [N.F5, Q], [N.G5, Q],
      [N.E5, E], [N.C5, E], [N.A4, E], [N.C5, E], [N.D5, Q], [N.B4, Q],
      [N.C5, Q], [N.E5, Q], [N.G5, Q], [N.REST, Q],
    ];
    this.currentBass = [
      [N.C3, E], [N.C4, E], [N.E3, E], [N.C4, E], [N.G3, Q], [N.F3, Q],
      [N.D3, E], [N.D4, E], [N.G3, E], [N.B3, E], [N.D3, Q], [N.G3, Q],
      [N.A2, E], [N.A3, E], [N.E3, E], [N.A3, E], [N.G3, Q], [N.G2, Q],
      [N.C3, Q], [N.G3, Q], [N.C4, Q], [N.REST, Q],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initBossMusic() {
    const S = 0.11;
    const E = 0.22;
    this.currentScore = [
      [N.E4, S], [N.E4, S], [N.G4, S], [N.E4, S], [N.As4, S], [N.A4, S], [N.G4, E],
      [N.E4, S], [N.E4, S], [N.B4, S], [N.As4, S], [N.A4, S], [N.G4, S], [N.Fs4, E],
      [N.E5, S], [N.Ds5, S], [N.D5, S], [N.Cs5, S], [N.C5, S], [N.B4, S], [N.As4, E],
    ];
    this.currentBass = [
      [N.E2 || 82.41, S], [N.E3, S], [N.E2 || 82.41, S], [N.E3, S], [N.G3, S], [N.Fs3, S], [N.E3, E],
      [N.E2 || 82.41, S], [N.E3, S], [N.G3, S], [N.Fs3, S], [N.F3, S], [N.E3, S], [N.Ds3, E],
      [N.C3, S], [N.B2, S], [N.As2 || 116.54, S], [N.A2, S], [N.G2, S], [N.Fs2 || 92.5, S], [N.E2 || 82.41, E],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initSuperSonicMusic() {
    const S = 0.10;
    const E = 0.20;
    this.currentScore = [
      [N.C5, S], [N.E5, S], [N.G5, S], [N.C6, S], [N.B5, S], [N.G5, S], [N.E5, E],
      [N.D5, S], [N.F5, S], [N.A5, S], [N.D6, S], [N.C6, S], [N.A5, S], [N.F5, E],
      [N.E5, S], [N.G5, S], [N.B5, S], [N.E6, S], [N.D6, S], [N.B5, S], [N.G5, E],
    ];
    this.currentBass = [
      [N.C3, S], [N.C4, S], [N.G3, S], [N.C4, S], [N.E3, S], [N.C4, S], [N.G3, E],
      [N.D3, S], [N.D4, S], [N.A3, S], [N.D4, S], [N.F3, S], [N.D4, S], [N.A3, E],
      [N.E3, S], [N.E4, S], [N.B3, S], [N.E4, S], [N.G3, S], [N.E4, S], [N.B3, E],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private initActClearMusic() {
    const E = 0.14;
    const Q = 0.28;
    const H = 0.56;
    this.currentScore = [
      [N.C5, E], [N.D5, E], [N.E5, E], [N.G5, E], [N.C6, Q], [N.G5, E], [N.C6, H],
      [N.REST, H],
    ];
    this.currentBass = [
      [N.C3, E], [N.G3, E], [N.C4, E], [N.G3, E], [N.C3, Q], [N.G3, E], [N.C3, H],
      [N.REST, H],
    ];
    this.musicStep = 0;
    this.playNextFmSlice();
  }

  private playNextFmSlice() {
    const target = this.musicBusGain || this.musicGain;
    if (!this.musicEnabled || this.musicPaused || !this.ctx || !target || this.currentScore.length === 0) {
      return;
    }
    if (this.ctx.state !== 'running') {
      this.resume();
      return;
    }

    const [noteFreq, rawDur] = this.currentScore[this.musicStep % this.currentScore.length];
    const [bassFreq] = this.currentBass[this.musicStep % this.currentBass.length];
    const noteDur = rawDur / this.tempoMultiplier;
    const now = this.ctx.currentTime;

    if (noteFreq > 0) {
      const osc = this.ctx.createOscillator();
      const mod = this.ctx.createOscillator();
      const modGain = this.ctx.createGain();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(noteFreq, now);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(noteFreq * 2, now);
      modGain.gain.setValueAtTime(noteFreq * 1.15, now);
      modGain.gain.exponentialRampToValueAtTime(noteFreq * 0.2, now + noteDur * 0.85);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.01, now + Math.max(0.03, noteDur * 0.92));

      mod.connect(modGain);
      modGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(target);
      osc.start(now);
      mod.start(now);
      osc.stop(now + noteDur);
      mod.stop(now + noteDur);

      const stopVoice = () => {
        try {
          osc.stop();
          mod.stop();
        } catch {
          // ignore
        }
      };
      this.activeVoiceStops.add(stopVoice);
      osc.onended = () => this.activeVoiceStops.delete(stopVoice);
    }

    if (bassFreq > 0) {
      const bOsc = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassFreq, now);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(640, now);

      bGain.gain.setValueAtTime(0.001, now);
      bGain.gain.linearRampToValueAtTime(0.2, now + 0.005);
      bGain.gain.exponentialRampToValueAtTime(0.01, now + Math.max(0.03, noteDur * 0.9));

      bOsc.connect(lp);
      lp.connect(bGain);
      bGain.connect(target);
      bOsc.start(now);
      bOsc.stop(now + noteDur);
    }

    this.musicStep++;
    if (this.currentTrack === 'act_clear' && this.musicStep >= this.currentScore.length) {
      return;
    }

    this.musicTimer = window.setTimeout(() => {
      this.musicTimer = null;
      this.playNextFmSlice();
    }, noteDur * 1000);
  }

  private startMidiScheduler() {
    if (!this.ctx || !this.activeMidi || this.activeMidi.notes.length === 0) return;
    if (this.ctx.state !== 'running') {
      this.resume();
      return;
    }
    this.stopMusicSequence();
    this.midiStartTime = this.ctx.currentTime + 0.05;
    this.midiLoopNum = 0;
    this.midiNextIdx = 0;

    const tick = () => {
      if (!this.musicEnabled || this.musicPaused || !this.ctx || !this.activeMidi) {
        this.stopMusicSequence();
        return;
      }
      if (this.ctx.state !== 'running') return;
      const bgm = this.activeMidi;
      const loopDur = Math.max(0.5, bgm.durationSec / this.tempoMultiplier);
      const now = this.ctx.currentTime;
      const horizon = now + 0.25;
      let count = 0;

      while (count < 40) {
        const note = bgm.notes[this.midiNextIdx];
        const when = this.midiStartTime + this.midiLoopNum * loopDur + note.t / this.tempoMultiplier;
        if (when > horizon) break;
        if (when >= now - 0.03) {
          this.triggerMidiNote(Math.max(now, when), note);
          count++;
        }
        this.midiNextIdx++;
        if (this.midiNextIdx >= bgm.notes.length) {
          this.midiNextIdx = 0;
          this.midiLoopNum++;
        }
      }
    };

    tick();
    this.midiTimer = window.setInterval(tick, 60);
  }

  private triggerMidiNote(playAt: number, note: MidiBgmNote) {
    const dest = this.musicBusGain || this.musicGain;
    if (!this.ctx || !dest) return;

    const dur = Math.max(0.03, Math.min(2.5, note.d / this.tempoMultiplier));
    const stopAt = playAt + dur;
    const vel = Math.max(0.15, Math.min(1, note.v));

    if (note.r === 3) {
      const buf = this.getNoiseBuffer();
      if (note.m === 35 || note.m === 36) {
        const kick = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(140, playAt);
        kick.frequency.exponentialRampToValueAtTime(42, playAt + 0.09);
        g.gain.setValueAtTime(0.24 * vel, playAt);
        g.gain.exponentialRampToValueAtTime(0.001, playAt + 0.12);
        kick.connect(g);
        g.connect(dest);
        kick.start(playAt);
        kick.stop(playAt + 0.13);
      } else if (buf) {
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = note.m === 38 || note.m === 40 ? 'bandpass' : 'highpass';
        hp.frequency.setValueAtTime(note.m === 38 || note.m === 40 ? 1800 : 5500, playAt);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11 * vel, playAt);
        g.gain.exponentialRampToValueAtTime(0.001, playAt + 0.09);
        src.connect(hp);
        hp.connect(g);
        g.connect(dest);
        src.start(playAt);
        src.stop(playAt + 0.1);
      }
      return;
    }

    const freq = midiNoteToFreq(note.m);
    const preset = classifySnesInstrument(note.p, note.r);
    const spec = getSnesInstrumentSpec(preset);
    const osc = this.ctx.createOscillator();
    const wave = this.snesWavetableBank?.getWave(spec.waveId);
    if (wave && typeof osc.setPeriodicWave === 'function') {
      osc.setPeriodicWave(wave);
    } else {
      osc.type = note.r === 1 ? 'triangle' : 'square';
    }
    osc.frequency.setValueAtTime(freq, playAt);

    const g = this.ctx.createGain();
    const peak = Math.min(0.22, spec.baseAmp * vel * (note.r === 2 ? 0.55 : 0.8));
    g.gain.setValueAtTime(0.001, playAt);
    g.gain.linearRampToValueAtTime(peak, playAt + Math.min(0.02, spec.attackSec));
    g.gain.exponentialRampToValueAtTime(0.001, stopAt);

    osc.connect(g);
    g.connect(dest);
    osc.start(playAt);
    osc.stop(stopAt + 0.01);

    const stopFn = () => {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    };
    this.activeVoiceStops.add(stopFn);
    osc.onended = () => this.activeVoiceStops.delete(stopFn);
  }
}
