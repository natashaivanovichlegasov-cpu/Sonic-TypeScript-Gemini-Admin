/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Music, Play, Square, X } from 'lucide-react';
import { SoundEngine, SonicMusicTrack } from '../game/audio.ts';
import { SONIC_SOUND_TEST_CATALOG } from '../game/soundTest.ts';

interface SoundTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  sound: SoundEngine;
}

export const SoundTestModal: React.FC<SoundTestModalProps> = ({ isOpen, onClose, sound }) => {
  const [playingTrack, setPlayingTrack] = useState<SonicMusicTrack>(sound.currentTrack);

  if (!isOpen) return null;

  const handlePlay = (track: SonicMusicTrack) => {
    sound.setPaused(false);
    sound.setMusicEnabled(true);
    sound.playMusic(track, true);
    setPlayingTrack(track);
  };

  const handleStop = () => {
    sound.playMusic('none', true);
    setPlayingTrack('none');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#111827] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Music className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-bold text-white">Sound Test · FM & MIDI</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[65vh] overflow-y-auto space-y-2">
          {SONIC_SOUND_TEST_CATALOG.map(entry => {
            const isActive = playingTrack === entry.track;
            return (
              <div
                key={entry.code}
                className={`flex items-center justify-between gap-4 px-4 py-3 rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-blue-950/50 border-blue-500/60'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="font-tabular text-xs font-bold text-amber-400">
                      #{entry.code}
                    </span>
                    <span className="text-sm font-semibold text-white truncate">
                      {entry.label}
                    </span>
                    <span className="text-xs text-slate-400 font-tabular">
                      {entry.source}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{entry.subtitle}</p>
                </div>

                <button
                  type="button"
                  onClick={() => (isActive ? handleStop() : handlePlay(entry.track))}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-red-600 hover:bg-red-500 text-white'
                      : 'bg-blue-600 hover:bg-blue-500 text-white'
                  }`}
                >
                  {isActive ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isActive ? 'Parar' : 'Tocar'}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => sound.playRing()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 cursor-pointer"
            >
              SFX Anel
            </button>
            <button
              type="button"
              onClick={() => sound.playSpinDashRelease()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 cursor-pointer"
            >
              SFX Spin Dash
            </button>
            <button
              type="button"
              onClick={() => sound.playSpring()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-red-300 cursor-pointer"
            >
              SFX Mola
            </button>
            <button
              type="button"
              onClick={() => sound.playSuperTransform()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-amber-200 cursor-pointer"
            >
              SFX Super
            </button>
            <button
              type="button"
              onClick={() => sound.playFireDash()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-orange-300 cursor-pointer"
            >
              SFX Fogo
            </button>
            <button
              type="button"
              onClick={() => sound.playBubbleBounce(true)}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-teal-300 cursor-pointer"
            >
              SFX Bolha
            </button>
            <button
              type="button"
              onClick={() => sound.playLightningJump()}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-yellow-300 cursor-pointer"
            >
              SFX Raio
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
