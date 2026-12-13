/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Volume2, VolumeX, Pause, Play } from 'lucide-react';
import { GameScreenState, GameStats } from '../game/types.ts';

interface RetroHUDProps {
  stats: GameStats;
  screenState: GameScreenState;
  isMuted: boolean;
  effectiveRenderScale: number;
  bufferWidth: number;
  bufferHeight: number;
  onToggleMute: () => void;
  onTogglePause: () => void;
}

export const RetroHUD: React.FC<RetroHUDProps> = ({
  stats,
  screenState,
  isMuted,
  effectiveRenderScale,
  bufferWidth,
  bufferHeight,
  onToggleMute,
  onTogglePause,
}) => {
  const mins = Math.floor(stats.timeSec / 60);
  const secs = String(stats.timeSec % 60).padStart(2, '0');
  const formattedScore = String(stats.score).padStart(6, '0');
  const formattedHigh = String(stats.highScore).padStart(6, '0');

  const shieldInfo =
    stats.shield === 'flame'
      ? {
          label: 'FOGO · Dash',
          classes: 'bg-orange-500/20 border-orange-400/60 text-orange-200',
        }
      : stats.shield === 'bubble'
      ? {
          label: 'BOLHA · Quique',
          classes: 'bg-teal-500/20 border-teal-400/60 text-teal-200',
        }
      : stats.shield === 'lightning'
      ? {
          label: 'RAIO · 2º Pulo',
          classes: 'bg-yellow-500/20 border-yellow-400/60 text-yellow-200',
        }
      : stats.shield === 'classic'
      ? {
          label: 'ESCUDO',
          classes: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
        }
      : null;

  const scaleFormatted = Number.isInteger(effectiveRenderScale)
    ? `${effectiveRenderScale}x`
    : `${effectiveRenderScale.toFixed(1)}x`;
  const resolutionLabel =
    effectiveRenderScale > 1 ? `HD ${scaleFormatted}` : scaleFormatted;

  return (
    <div className="w-full bg-[#0e1526] border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-4 select-none">
      <div className="flex flex-wrap items-center gap-5 sm:gap-7">
        <div className="flex items-baseline gap-2">
          <span className="font-arcade text-[10px] text-amber-400">SCORE</span>
          <span className="font-tabular text-sm font-bold text-white tracking-wider">
            {formattedScore}
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-arcade text-[10px] text-amber-400">TIME</span>
          <span className="font-tabular text-sm font-bold text-white">
            {mins}:{secs}
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span
            className={`font-arcade text-[10px] ${
              stats.rings === 0 ? 'text-red-400' : 'text-amber-400'
            }`}
          >
            RINGS
          </span>
          <span
            className={`font-tabular text-sm font-bold ${
              stats.rings === 0 ? 'text-red-400' : 'text-amber-300'
            }`}
          >
            {String(stats.rings).padStart(3, '0')}
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="font-arcade text-[10px] text-sky-400">VIDAS</span>
          <span className="font-tabular text-sm font-bold text-white">
            x{stats.lives}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-300">
        {shieldInfo && (
          <div
            className={`px-2.5 py-1 rounded border font-tabular text-[11px] font-bold tracking-wide whitespace-nowrap shrink-0 ${shieldInfo.classes}`}
          >
            {shieldInfo.label}
          </div>
        )}

        {stats.activePatchVersion ? (
          <div
            title={`Resolução interna do canvas: ${bufferWidth}×${bufferHeight}px`}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500/15 border border-amber-400/50 text-amber-200 font-tabular text-[11px] font-semibold whitespace-nowrap shrink-0"
          >
            <span>v{stats.activePatchVersion}</span>
            {stats.activePatchTitle && (
              <span className="hidden sm:inline text-amber-100">· {stats.activePatchTitle}</span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 font-bold">
              {resolutionLabel}
            </span>
          </div>
        ) : (
          <div
            title={`Update ${stats.appliedSystemUpdateId || 'STS.C.C.2143.7EA'} aplicado · Canvas ${bufferWidth}×${bufferHeight}px`}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/50 text-emerald-200 font-tabular text-[11px] font-semibold whitespace-nowrap shrink-0"
          >
            <span>{stats.appliedSystemUpdateId || 'STS.C.C.2143.7EA'}</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 font-bold">
              {resolutionLabel}
            </span>
          </div>
        )}

        <div className="hidden md:flex items-center gap-2 font-tabular text-xs text-slate-400">
          <span className="text-slate-200 font-semibold">
            {stats.zoneName} · ACT {stats.actNumber}
          </span>
          <span aria-hidden="true">/</span>
          <span>TOP {formattedHigh}</span>
          <span aria-hidden="true">/</span>
          <span>ESMERALDAS {stats.emeralds}/7</span>
          {stats.isSuper && (
            <>
              <span aria-hidden="true">/</span>
              <span className="text-amber-300 font-semibold">SUPER</span>
            </>
          )}
          {stats.airSec !== null && (
            <>
              <span aria-hidden="true">/</span>
              <span className={stats.airSec <= 5 ? 'text-red-400 font-bold' : 'text-cyan-300'}>
                AR {stats.airSec}s
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(screenState === 'PLAYING' || screenState === 'PAUSED') && (
            <button
              type="button"
              onClick={onTogglePause}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {screenState === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{screenState === 'PAUSED' ? 'Continuar' : 'Pausar'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Ativar som' : 'Silenciar som'}
            className="p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
          </button>
        </div>
      </div>
    </div>
  );
};
