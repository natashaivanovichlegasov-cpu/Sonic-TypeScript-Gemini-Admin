/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Award,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  isVerifiedAdminUser,
  subscribeToAuthState,
  subscribeToLatestGameUpdate,
} from '../firebase.ts';
import { AchievementDef, AchievementView } from '../game/achievements.ts';
import { SonicGameEngine } from '../game/engine.ts';
import { STAGE_CATALOG } from '../game/levels.ts';
import { getLastPlayerName, saveNewScore } from '../game/scoreboard.ts';
import {
  ActClearBreakdown,
  CharacterId,
  GameDifficulty,
  GamepadControls,
  GameScreenState,
  GameStats,
  GameUpdateManifest,
} from '../game/types.ts';
import { AchievementsModal } from './AchievementsModal.tsx';
import { AdminUpdateModal } from './AdminUpdateModal.tsx';
import { LeaderboardModal } from './LeaderboardModal.tsx';
import { RetroHUD } from './RetroHUD.tsx';
import { SettingsModal, SonicSettings } from './SettingsModal.tsx';
import { SoundTestModal } from './SoundTestModal.tsx';
import { TouchControls } from './TouchControls.tsx';

const DEFAULT_CONTROLS: GamepadControls = {
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  special: false,
  pause: false,
};

export const GameCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<SonicGameEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new SonicGameEngine();
  }
  const engine = engineRef.current;

  const controlsRef = useRef<GamepadControls>({ ...DEFAULT_CONTROLS });
  const touchControlsRef = useRef<GamepadControls>({ ...DEFAULT_CONTROLS });
  const [touchState, setTouchState] = useState<GamepadControls>({ ...DEFAULT_CONTROLS });

  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [stats, setStats] = useState<GameStats>(() => engine.getStats());
  const [actBreakdown, setActBreakdown] = useState<ActClearBreakdown | null>(null);

  // Title setup selections
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('sonic');
  const [selectedStageId, setSelectedStageId] = useState<string>('green_hill_1');
  const [selectedDifficulty, setSelectedDifficulty] = useState<GameDifficulty>('classic');
  const [playerName, setPlayerName] = useState<string>(() => getLastPlayerName());
  const [scoreSaved, setScoreSaved] = useState<boolean>(false);

  // Modals & UI
  const [isSoundTestOpen, setIsSoundTestOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isAchievementsOpen, setIsAchievementsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAdminUpdateOpen, setIsAdminUpdateOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [activeManifest, setActiveManifest] = useState<GameUpdateManifest | null>(null);
  const activeManifestRef = useRef<GameUpdateManifest | null>(null);
  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() => {
    try {
      return Math.max(1, window.devicePixelRatio || 1);
    } catch {
      return 1;
    }
  });
  const [livePatchBanner, setLivePatchBanner] = useState<{
    version: string;
    title: string | null;
    notes: string;
  } | null>(null);
  const [devModeEnabled, setDevModeEnabled] = useState<boolean>(() => {
    try {
      if (import.meta.env.DEV) return true;
      const params = new URLSearchParams(window.location.search);
      if (params.get('admin') === '1' || params.get('dev') === '1') return true;
      return window.localStorage.getItem('sonic_dev_mode') === '1';
    } catch {
      return Boolean(import.meta.env.DEV);
    }
  });
  const lastNotifiedVersionRef = useRef<string | null>(null);
  const [achievementViews, setAchievementViews] = useState<AchievementView[]>(() =>
    engine.achievements.getViews()
  );
  const [toastAchievement, setToastAchievement] = useState<AchievementDef | null>(null);

  const [settings, setSettings] = useState<SonicSettings>({
    volume: 0.65,
    musicEnabled: true,
    sfxEnabled: true,
    widescreen: true,
    scanlines: true,
    showTouchControls: false,
    renderScale: 2,
    enhancedGraphics: true,
  });
  const settingsRenderScaleRef = useRef<number>(2);

  // Detect touch device automatically on first mount
  useEffect(() => {
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (hasTouch && window.innerWidth < 900) {
      setSettings(prev => ({ ...prev, showTouchControls: true }));
    }
  }, []);

  // Wire engine callbacks & achievement toast
  useEffect(() => {
    engine.onStatsUpdate = nextStats => {
      setStats(nextStats);
    };
    engine.onScreenChange = (nextState, breakdown) => {
      setScreenState(nextState);
      if (breakdown !== undefined) {
        setActBreakdown(breakdown);
      }
      if (nextState === 'GAME_OVER' || nextState === 'VICTORY_ALL') {
        setScoreSaved(false);
      }
    };
    const unsub = engine.achievements.subscribe(def => {
      setAchievementViews(engine.achievements.getViews());
      setToastAchievement(def);
      window.setTimeout(() => {
        setToastAchievement(prev => (prev?.id === def.id ? null : prev));
      }, 3600);
    });
    return unsub;
  }, [engine]);

  // Real-time Firebase Auth & Live Update listener (game_updates/latest)
  useEffect(() => {
    const unsubAuth = subscribeToAuthState(user => {
      setAuthUser(user);
    });

    const unsubUpdates = subscribeToLatestGameUpdate(
      manifest => {
        activeManifestRef.current = manifest;
        setActiveManifest(manifest);
        engine.applyLiveUpdate(manifest);
        if (manifest && lastNotifiedVersionRef.current !== manifest.version) {
          lastNotifiedVersionRef.current = manifest.version;
          const banner = {
            version: manifest.version,
            title: manifest.patchData?.visuals?.updateTitle ?? null,
            notes: manifest.notes || '',
          };
          setLivePatchBanner(banner);
          window.setTimeout(() => {
            setLivePatchBanner(prev => (prev?.version === banner.version ? null : prev));
          }, 7000);
        }
      },
      err => {
        console.error('Erro ao sincronizar game_updates/latest:', err);
      }
    );

    const updateDpr = () => {
      setDevicePixelRatio(Math.max(1, window.devicePixelRatio || 1));
    };
    window.addEventListener('resize', updateDpr);

    return () => {
      unsubAuth();
      unsubUpdates();
      window.removeEventListener('resize', updateDpr);
    };
  }, [engine]);

  // Apply display & audio settings
  useEffect(() => {
    const viewW = settings.widescreen ? 400 : 320;
    const viewH = 224;
    engine.setViewportSize(viewW, viewH);
    engine.setEnhancedGraphics(settings.enhancedGraphics);
    engine.sound.setVolume(settings.volume);
    engine.sound.setMusicEnabled(settings.musicEnabled);
    engine.sound.sfxEnabled = settings.sfxEnabled;
    settingsRenderScaleRef.current = settings.renderScale;
  }, [engine, settings]);

  // Keyboard Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setDevModeEnabled(prev => {
          const next = !prev;
          try {
            window.localStorage.setItem('sonic_dev_mode', next ? '1' : '0');
          } catch {
            // ignore storage errors
          }
          if (next) {
            setIsAdminUpdateOpen(true);
          } else {
            setIsAdminUpdateOpen(false);
          }
          return next;
        });
        return;
      }
      const key = e.key.toLowerCase();
      if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)
      ) {
        e.preventDefault();
      }
      engine.sound.resume();

      if (key === 'arrowleft' || key === 'a') controlsRef.current.left = true;
      if (key === 'arrowright' || key === 'd') controlsRef.current.right = true;
      if (key === 'arrowup' || key === 'w') controlsRef.current.up = true;
      if (key === 'arrowdown' || key === 's') controlsRef.current.down = true;
      if (key === ' ' || key === 'z' || key === 'j' || key === 'k') {
        controlsRef.current.jump = true;
      }
      if (key === 'x' || key === 'e' || key === 'shift') {
        controlsRef.current.special = true;
      }
      if (key === 'p' || key === 'escape') {
        controlsRef.current.pause = true;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') controlsRef.current.left = false;
      if (key === 'arrowright' || key === 'd') controlsRef.current.right = false;
      if (key === 'arrowup' || key === 'w') controlsRef.current.up = false;
      if (key === 'arrowdown' || key === 's') controlsRef.current.down = false;
      if (key === ' ' || key === 'z' || key === 'j' || key === 'k') {
        controlsRef.current.jump = false;
      }
      if (key === 'x' || key === 'e' || key === 'shift') {
        controlsRef.current.special = false;
      }
      if (key === 'p' || key === 'escape') {
        controlsRef.current.pause = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [engine]);

  // Fixed 60Hz Game Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const STEP_MS = 1000 / 60;

    const frame = (now: number) => {
      const dt = Math.min(64, now - lastTime);
      lastTime = now;
      accumulator += dt;

      // Poll optional USB/Bluetooth Gamepad
      let gpControls: Partial<GamepadControls> = {};
      try {
        const pads = navigator.getGamepads?.();
        const pad = pads?.[0];
        if (pad) {
          gpControls = {
            left: (pad.axes[0] ?? 0) < -0.35 || Boolean(pad.buttons[14]?.pressed),
            right: (pad.axes[0] ?? 0) > 0.35 || Boolean(pad.buttons[15]?.pressed),
            up: (pad.axes[1] ?? 0) < -0.35 || Boolean(pad.buttons[12]?.pressed),
            down: (pad.axes[1] ?? 0) > 0.35 || Boolean(pad.buttons[13]?.pressed),
            jump: Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed),
            special: Boolean(pad.buttons[1]?.pressed || pad.buttons[3]?.pressed),
            pause: Boolean(pad.buttons[9]?.pressed),
          };
        }
      } catch {
        // Ignore gamepad errors
      }

      const merged: GamepadControls = {
        left: controlsRef.current.left || touchControlsRef.current.left || Boolean(gpControls.left),
        right: controlsRef.current.right || touchControlsRef.current.right || Boolean(gpControls.right),
        up: controlsRef.current.up || touchControlsRef.current.up || Boolean(gpControls.up),
        down: controlsRef.current.down || touchControlsRef.current.down || Boolean(gpControls.down),
        jump: controlsRef.current.jump || touchControlsRef.current.jump || Boolean(gpControls.jump),
        special: controlsRef.current.special || touchControlsRef.current.special || Boolean(gpControls.special),
        pause: controlsRef.current.pause || touchControlsRef.current.pause || Boolean(gpControls.pause),
      };

      while (accumulator >= STEP_MS) {
        engine.update(merged);
        accumulator -= STEP_MS;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const rawPatchScale =
          activeManifestRef.current?.patchData?.visuals?.renderScale ??
          activeManifestRef.current?.patchData?.renderScale;
        const patchScale =
          typeof rawPatchScale === 'number' && Number.isFinite(rawPatchScale)
            ? Math.max(1, Math.min(4, rawPatchScale))
            : Math.max(1, Math.min(4, settingsRenderScaleRef.current));
        const dpr = Math.max(1, window.devicePixelRatio || 1);
        const effectiveScale = Math.min(8, Math.round(patchScale * dpr * 100) / 100);
        const targetW = Math.max(1, Math.round(engine.viewWidth * effectiveScale));
        const targetH = Math.max(1, Math.round(engine.viewHeight * effectiveScale));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(effectiveScale, effectiveScale);
        ctx.imageSmoothingEnabled = false;
        engine.render(ctx);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [engine]);

  // Fullscreen listener
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleTouchChange = useCallback((patch: Partial<GamepadControls>) => {
    engine.sound.resume();
    touchControlsRef.current = { ...touchControlsRef.current, ...patch };
    setTouchState({ ...touchControlsRef.current });
  }, [engine]);

  const handleStartGame = () => {
    engine.sound.resume();
    setScoreSaved(false);
    engine.startNewGame(selectedStageId, selectedCharacter, selectedDifficulty);
  };

  const handleReturnToTitle = () => {
    engine.screenState = 'TITLE_MENU';
    engine.sound.setPaused(false);
    engine.sound.playMusic('title', true);
    setScreenState('TITLE_MENU');
  };

  const handleToggleMute = () => {
    const nextMuted = engine.sound.toggleMute();
    setIsMuted(nextMuted);
  };

  const handleToggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleSaveFinalScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (scoreSaved) return;
    saveNewScore(
      stats.score,
      stats.rings,
      `${stats.zoneName} ${stats.actNumber}`,
      playerName,
      stats.character,
      stats.difficulty
    );
    setScoreSaved(true);
  };

  const canvasAspectClass = settings.widescreen ? 'aspect-[400/224]' : 'aspect-[320/224]';
  const logicalWidth = settings.widescreen ? 400 : 320;
  const logicalHeight = 224;
  const rawPatchRenderScale =
    activeManifest?.patchData?.visuals?.renderScale ??
    activeManifest?.patchData?.renderScale;
  const patchRenderScale =
    typeof rawPatchRenderScale === 'number' && Number.isFinite(rawPatchRenderScale)
      ? Math.max(1, Math.min(4, rawPatchRenderScale))
      : Math.max(1, Math.min(4, settings.renderScale));
  const effectiveRenderScale = Math.min(
    8,
    Math.round(patchRenderScale * devicePixelRatio * 100) / 100
  );
  const bufferWidth = Math.max(1, Math.round(logicalWidth * effectiveRenderScale));
  const bufferHeight = Math.max(1, Math.round(logicalHeight * effectiveRenderScale));
  const effectiveScaleText = Number.isInteger(effectiveRenderScale)
    ? `${effectiveRenderScale}x`
    : `${effectiveRenderScale.toFixed(1)}x`;
  const effectiveResolutionLabel =
    effectiveRenderScale > 1 ? `HD ${effectiveScaleText}` : effectiveScaleText;
  const canAccessAdminPanel = devModeEnabled || isVerifiedAdminUser(authUser);

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
      {/* Clean 3-Zone Top Bar */}
      <header className="w-full border-b border-slate-800/80 bg-[#0d1424] px-4 sm:px-8 py-3 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={e => {
            e.preventDefault();
            handleReturnToTitle();
          }}
          className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Sonic TypeScript
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={handleReturnToTitle}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fases
          </button>
          <button
            type="button"
            onClick={() => {
              engine.sound.resume();
              setIsSoundTestOpen(true);
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sound Test
          </button>
          <button
            type="button"
            onClick={() => {
              setAchievementViews(engine.achievements.getViews());
              setIsAchievementsOpen(true);
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Conquistas
          </button>
          <button
            type="button"
            onClick={() => setIsLeaderboardOpen(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Placar
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configurações</span>
          </button>
        </div>
      </header>

      {/* Main Playable Arcade Stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-4 sm:py-6">
        <div
          ref={stageContainerRef}
          className="w-full max-w-5xl bg-[#0e1526] border border-slate-800 rounded-xl overflow-hidden shadow-2xl flex flex-col"
        >
          {/* Genesis Top HUD Strip */}
          <RetroHUD
            stats={stats}
            screenState={screenState}
            isMuted={isMuted}
            effectiveRenderScale={effectiveRenderScale}
            bufferWidth={bufferWidth}
            bufferHeight={bufferHeight}
            onToggleMute={handleToggleMute}
            onTogglePause={() => engine.togglePause()}
          />

          {/* Live Patch Info & MOTD Banner */}
          {(stats.activePatchVersion || stats.motd) && (
            <div className="px-4 py-1.5 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-amber-300 text-center">
              {stats.activePatchVersion && (
                <span className="font-tabular font-bold text-amber-200">
                  UPDATE v{stats.activePatchVersion}
                  {stats.activePatchTitle ? ` · ${stats.activePatchTitle}` : ''} ·{' '}
                  <span className="text-sky-300">
                    {effectiveResolutionLabel} ({bufferWidth}×{bufferHeight})
                  </span>
                </span>
              )}
              {stats.motd && <span className="text-slate-300 truncate max-w-xl">{stats.motd}</span>}
            </div>
          )}

          {/* Canvas Viewport */}
          <div className={`relative w-full ${canvasAspectClass} bg-black overflow-hidden`}>
            <canvas
              ref={canvasRef}
              width={bufferWidth}
              height={bufferHeight}
              className="pixel-canvas w-full h-full block"
            />

            {/* Optional CRT Scanline Texture */}
            {settings.scanlines && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.6) 2px, rgba(0,0,0,0.6) 4px)',
                }}
              />
            )}

            {/* Boss HP Bar */}
            {screenState === 'PLAYING' && stats.bossHp !== null && stats.bossMaxHp !== null && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-slate-700 px-4 py-2 rounded-lg flex items-center gap-3">
                <span className="font-arcade text-[10px] text-red-400">DR. EGGMAN</span>
                <div className="w-36 h-2.5 bg-slate-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-all"
                    style={{ width: `${Math.max(0, (stats.bossHp / stats.bossMaxHp) * 100)}%` }}
                  />
                </div>
                <span className="font-tabular text-xs text-slate-300">
                  {stats.bossHp}/{stats.bossMaxHp}
                </span>
              </div>
            )}

            {/* Achievement Toast */}
            {toastAchievement && (
              <div className="absolute top-3 right-3 z-20 bg-slate-950/95 border border-amber-500/60 px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-3">
                <Award className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold text-amber-300">Conquista Desbloqueada</p>
                  <p className="text-xs font-bold text-white">{toastAchievement.title}</p>
                </div>
              </div>
            )}

            {/* Prominent Live Update Applied Banner */}
            {livePatchBanner && (
              <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md z-30 bg-slate-950/95 border border-amber-400/80 px-4 py-2.5 rounded-lg shadow-2xl flex items-start gap-3">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-arcade text-[10px] text-amber-300">
                      UPDATE APLICADO · v{livePatchBanner.version}
                    </span>
                    {livePatchBanner.title && (
                      <span className="text-xs font-bold text-white truncate">
                        {livePatchBanner.title}
                      </span>
                    )}
                  </div>
                  {livePatchBanner.notes && (
                    <p className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                      {livePatchBanner.notes}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLivePatchBanner(null)}
                  aria-label="Fechar aviso de atualização"
                  className="text-slate-400 hover:text-white text-xs px-1 cursor-pointer shrink-0"
                >
                  ×
                </button>
              </div>
            )}

            {/* TITLE MENU OVERLAY */}
            {screenState === 'TITLE_MENU' && (
              <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto">
                <div className="w-full max-w-2xl bg-[#0e1526]/95 border border-slate-700/80 rounded-xl p-5 sm:p-6 shadow-2xl space-y-5">
                  <div className="text-center space-y-1.5">
                    <h1 className="font-arcade text-xl sm:text-2xl text-amber-400 tracking-wide">
                      SONIC TYPESCRIPT
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Física 360°, Loops Verticais, Spin Dash, Esmeraldas do Caos & Motor FM/MIDI
                    </p>
                  </div>

                  {/* Character Select */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-300">
                      Personagem
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'sonic', name: 'Sonic', perk: 'Drop Dash & Velocidade' },
                          { id: 'tails', name: 'Tails', perk: 'Voo com Caudas' },
                          { id: 'knuckles', name: 'Knuckles', perk: 'Planar no Ar' },
                        ] as const
                      ).map(ch => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setSelectedCharacter(ch.id)}
                          className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            selectedCharacter === ch.id
                              ? 'bg-blue-600/25 border-blue-400 text-white'
                              : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-bold">{ch.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{ch.perk}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Zone Select */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-300">
                      Zona Inicial
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STAGE_CATALOG.map(st => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setSelectedStageId(st.id)}
                          className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            selectedStageId === st.id
                              ? 'bg-amber-500/15 border-amber-400 text-white'
                              : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">
                              {st.zoneName} · ACT {st.actNumber}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">{st.subtitle}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Difficulty & Start Button */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedDifficulty('classic')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                          selectedDifficulty === 'classic'
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Clássico (3 Vidas)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDifficulty('assisted')}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                          selectedDifficulty === 'assisted'
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Assistido (5 Vidas)
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-bold text-white flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>Iniciar Jogo</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* PAUSE OVERLAY */}
            {screenState === 'PAUSED' && (
              <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4">
                <div className="w-full max-w-sm bg-[#0e1526] border border-slate-700 rounded-xl p-6 text-center space-y-4">
                  <h2 className="font-arcade text-base text-amber-400">JOGO PAUSADO</h2>
                  <p className="text-xs text-slate-300">
                    {stats.zoneName} · ACT {stats.actNumber}
                  </p>
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => engine.togglePause()}
                      className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white cursor-pointer"
                    >
                      Continuar
                    </button>
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="w-full py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      Reiniciar Fase
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToTitle}
                      className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-400 cursor-pointer"
                    >
                      Voltar ao Menu
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ACT CLEAR SCORE TALLY */}
            {screenState === 'ACT_CLEAR' && actBreakdown && (
              <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-[#0e1526] border border-amber-500/50 rounded-xl p-6 space-y-4 shadow-2xl">
                  <div className="text-center">
                    <h2 className="font-arcade text-sm sm:text-base text-amber-400">
                      {stats.character.toUpperCase()} PASSOU DO ATO {actBreakdown.actNumber}
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">{actBreakdown.zoneName} ZONE</p>
                  </div>

                  <div className="space-y-2 text-sm border-y border-slate-800 py-3 font-tabular">
                    <div className="flex justify-between text-slate-300">
                      <span>Bônus de Tempo ({actBreakdown.timeSec}s)</span>
                      <span className="text-white font-bold">
                        +{actBreakdown.timeBonus.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-300">
                      <span>Bônus de Anéis ({actBreakdown.rings} × 100)</span>
                      <span className="text-amber-300 font-bold">
                        +{actBreakdown.ringBonus.toLocaleString('pt-BR')}
                      </span>
                    </div>
                    {actBreakdown.perfectBonus > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Bônus 50+ Anéis</span>
                        <span className="font-bold">
                          +{actBreakdown.perfectBonus.toLocaleString('pt-BR')}
                        </span>
                      </div>
                    )}
                    {actBreakdown.emeraldEarned && (
                      <div className="text-center text-xs font-bold text-emerald-400 pt-1">
                        Esmeralda do Caos conquistada!
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => engine.advanceAfterActClear()}
                    className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-bold text-white cursor-pointer"
                  >
                    Avançar
                  </button>
                </div>
              </div>
            )}

            {/* GAME OVER / FINAL VICTORY OVERLAY */}
            {(screenState === 'GAME_OVER' || screenState === 'VICTORY_ALL') && (
              <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center p-4">
                <div className="w-full max-w-md bg-[#0e1526] border border-slate-700 rounded-xl p-6 space-y-4 shadow-2xl">
                  <div className="text-center space-y-1">
                    <h2
                      className={`font-arcade text-lg ${
                        screenState === 'VICTORY_ALL' ? 'text-amber-400' : 'text-red-400'
                      }`}
                    >
                      {screenState === 'VICTORY_ALL' ? 'VITÓRIA TOTAL!' : 'GAME OVER'}
                    </h2>
                    <p className="text-xs text-slate-300">
                      Pontuação Final:{' '}
                      <span className="font-tabular font-bold text-white">
                        {stats.score.toLocaleString('pt-BR')}
                      </span>{' '}
                      · Esmeraldas: {stats.emeralds}/7
                    </p>
                  </div>

                  <form onSubmit={handleSaveFinalScore} className="space-y-2">
                    <label className="block text-xs text-slate-400">
                      Registrar no Placar de Recordes
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={12}
                        value={playerName}
                        onChange={e => setPlayerName(e.target.value)}
                        placeholder="SEU NOME"
                        className="flex-1 px-3 py-2 rounded-md bg-slate-900 border border-slate-700 text-sm text-white uppercase focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="submit"
                        disabled={scoreSaved}
                        className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:bg-emerald-600 text-slate-950 disabled:text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        {scoreSaved ? 'Salvo' : 'Salvar'}
                      </button>
                    </div>
                  </form>

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleStartGame}
                      className="flex-1 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Jogar Novamente</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToTitle}
                      className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      Menu
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Controls Legend & Quick Actions */}
          <div className="px-4 py-2.5 bg-[#0a101d] border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Mover: Setas / WASD</span>
              <span aria-hidden="true">·</span>
              <span>Pular: Espaço / Z</span>
              <span aria-hidden="true">·</span>
              <span>Spin Dash: Baixo + Pular</span>
              <span aria-hidden="true">·</span>
              <span>Super (50 Anéis + Esmeralda): E / Shift</span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {canAccessAdminPanel && (
                <button
                  type="button"
                  onClick={() => setIsAdminUpdateOpen(true)}
                  className="text-amber-300 hover:text-amber-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Updates Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsLeaderboardOpen(true)}
                className="md:hidden text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Placar</span>
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
                <span>{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Virtual Touch Gamepad (Mobile or Settings Enabled) */}
        {settings.showTouchControls && (
          <TouchControls
            controls={touchState}
            onChange={handleTouchChange}
            onTogglePause={() => engine.togglePause()}
          />
        )}
      </main>

      {/* Modals */}
      <SoundTestModal
        isOpen={isSoundTestOpen}
        onClose={() => setIsSoundTestOpen(false)}
        sound={engine.sound}
      />
      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
      />
      <AchievementsModal
        isOpen={isAchievementsOpen}
        onClose={() => setIsAchievementsOpen(false)}
        achievements={achievementViews}
        onReset={() => {
          engine.achievements.reset();
          setAchievementViews(engine.achievements.getViews());
        }}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onChange={patch => setSettings(prev => ({ ...prev, ...patch }))}
      />
      {canAccessAdminPanel && (
        <AdminUpdateModal
          isOpen={isAdminUpdateOpen}
          onClose={() => setIsAdminUpdateOpen(false)}
          authUser={authUser}
          activeManifest={activeManifest}
          getLiveContext={() => engine.getLiveContextSnapshot()}
        />
      )}
    </div>
  );
};
