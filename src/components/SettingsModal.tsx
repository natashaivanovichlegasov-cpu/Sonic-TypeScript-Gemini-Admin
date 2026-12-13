/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Settings, X } from 'lucide-react';

export interface SonicSettings {
  volume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  widescreen: boolean;
  scanlines: boolean;
  showTouchControls: boolean;
  renderScale: number;
  enhancedGraphics: boolean;
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SonicSettings;
  onChange: (next: Partial<SonicSettings>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111827] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 text-blue-400" />
            <h2 className="text-lg font-bold text-white">Configurações</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-slate-200">Volume Geral</span>
              <span className="font-tabular text-xs text-slate-400">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(settings.volume * 100)}
              onChange={e => onChange({ volume: Number(e.target.value) / 100 })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-200">Música (FM + MIDI)</span>
            <input
              type="checkbox"
              checked={settings.musicEnabled}
              onChange={e => onChange({ musicEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-500 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-200">Efeitos Sonoros (SFX)</span>
            <input
              type="checkbox"
              checked={settings.sfxEnabled}
              onChange={e => onChange({ sfxEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-500 cursor-pointer"
            />
          </label>

          <div>
            <span className="block text-slate-200 mb-2">Proporção da Tela</span>
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => onChange({ widescreen: true })}
                className={`py-2 px-3 rounded-md text-xs font-medium cursor-pointer ${
                  settings.widescreen ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Widescreen (16:9)
              </button>
              <button
                type="button"
                onClick={() => onChange({ widescreen: false })}
                className={`py-2 px-3 rounded-md text-xs font-medium cursor-pointer ${
                  !settings.widescreen ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Clássico (4:3)
              </button>
            </div>
          </div>

          <div>
            <span className="block text-slate-200 mb-2">Resolução Interna (Pixel Nitidez)</span>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-900 rounded-lg border border-slate-800">
              {[1, 2, 3, 4].map(scaleVal => (
                <button
                  key={scaleVal}
                  type="button"
                  onClick={() => onChange({ renderScale: scaleVal })}
                  className={`py-1.5 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                    settings.renderScale === scaleVal
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {scaleVal === 1 ? '1x' : `HD ${scaleVal}x`}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-200">Melhorias Gráficas (Rastro & Cartão de Fase)</span>
            <input
              type="checkbox"
              checked={settings.enhancedGraphics}
              onChange={e => onChange({ enhancedGraphics: e.target.checked })}
              className="w-4 h-4 accent-emerald-500 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-200">Linhas CRT Retrô</span>
            <input
              type="checkbox"
              checked={settings.scanlines}
              onChange={e => onChange({ scanlines: e.target.checked })}
              className="w-4 h-4 accent-blue-500 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-slate-200">Controles Touch na Tela</span>
            <input
              type="checkbox"
              checked={settings.showTouchControls}
              onChange={e => onChange({ showTouchControls: e.target.checked })}
              className="w-4 h-4 accent-blue-500 cursor-pointer"
            />
          </label>
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex justify-end bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
