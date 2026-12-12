/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause } from 'lucide-react';
import { GamepadControls } from '../game/types.ts';

interface TouchControlsProps {
  controls: GamepadControls;
  onChange: (patch: Partial<GamepadControls>) => void;
  onTogglePause: () => void;
}

/**
 * Virtual Genesis Gamepad adapted from Super Mario TypeScript TouchControls.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  controls,
  onChange,
  onTogglePause,
}) => {
  const dpadRef = useRef<HTMLDivElement>(null);

  const updateDpadFromPoint = (clientX: number, clientY: number) => {
    const el = dpadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const threshold = 14;

    onChange({
      left: dx < -threshold,
      right: dx > threshold,
      up: dy < -threshold,
      down: dy > threshold,
    });
  };

  const clearDpad = () => {
    onChange({ left: false, right: false, up: false, down: false });
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pt-3 pb-2 flex items-center justify-between gap-4 select-none touch-none">
      {/* Virtual D-Pad */}
      <div
        ref={dpadRef}
        onTouchStart={e => {
          e.preventDefault();
          const t = e.touches[0];
          if (t) updateDpadFromPoint(t.clientX, t.clientY);
        }}
        onTouchMove={e => {
          e.preventDefault();
          const t = e.touches[0];
          if (t) updateDpadFromPoint(t.clientX, t.clientY);
        }}
        onTouchEnd={e => {
          e.preventDefault();
          clearDpad();
        }}
        onTouchCancel={clearDpad}
        className="relative w-36 h-36 rounded-full bg-slate-900 border-2 border-slate-700 flex items-center justify-center shadow-inner"
      >
        <div
          className={`absolute top-2 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center ${
            controls.up ? 'bg-blue-500 text-white' : 'text-slate-400'
          }`}
        >
          <ArrowUp className="w-5 h-5" />
        </div>
        <div
          className={`absolute bottom-2 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full flex items-center justify-center ${
            controls.down ? 'bg-blue-500 text-white' : 'text-slate-400'
          }`}
        >
          <ArrowDown className="w-5 h-5" />
        </div>
        <div
          className={`absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center ${
            controls.left ? 'bg-blue-500 text-white' : 'text-slate-400'
          }`}
        >
          <ArrowLeft className="w-5 h-5" />
        </div>
        <div
          className={`absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center ${
            controls.right ? 'bg-blue-500 text-white' : 'text-slate-400'
          }`}
        >
          <ArrowRight className="w-5 h-5" />
        </div>
        <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-600" />
      </div>

      {/* Start / Pause */}
      <button
        type="button"
        onClick={onTogglePause}
        className="px-4 py-2 rounded-md bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 active:scale-95 transition-transform"
      >
        <Pause className="w-3.5 h-3.5" />
        <span>Start</span>
      </button>

      {/* Genesis A / B / C Buttons */}
      <div className="flex items-center gap-3">
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onTouchStart={e => {
              e.preventDefault();
              onChange({ special: true });
            }}
            onTouchEnd={e => {
              e.preventDefault();
              onChange({ special: false });
            }}
            onMouseDown={() => onChange({ special: true })}
            onMouseUp={() => onChange({ special: false })}
            onMouseLeave={() => onChange({ special: false })}
            className={`w-12 h-12 rounded-full font-arcade text-xs border-2 transition-transform ${
              controls.special
                ? 'bg-amber-400 text-slate-950 border-amber-200 scale-95'
                : 'bg-amber-600 text-white border-amber-400'
            }`}
          >
            C
          </button>
          <span className="text-[10px] text-slate-400 font-medium">Super</span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onTouchStart={e => {
              e.preventDefault();
              onChange({ down: true, jump: true });
            }}
            onTouchEnd={e => {
              e.preventDefault();
              onChange({ down: false, jump: false });
            }}
            onMouseDown={() => onChange({ down: true, jump: true })}
            onMouseUp={() => onChange({ down: false, jump: false })}
            onMouseLeave={() => onChange({ down: false, jump: false })}
            className="w-14 h-14 rounded-full font-arcade text-xs bg-slate-700 active:bg-slate-600 text-white border-2 border-slate-500 active:scale-95 transition-transform"
          >
            B
          </button>
          <span className="text-[10px] text-slate-400 font-medium">Spin</span>
        </div>

        <div className="flex flex-col items-center gap-1 -translate-y-2">
          <button
            type="button"
            onTouchStart={e => {
              e.preventDefault();
              onChange({ jump: true });
            }}
            onTouchEnd={e => {
              e.preventDefault();
              onChange({ jump: false });
            }}
            onMouseDown={() => onChange({ jump: true })}
            onMouseUp={() => onChange({ jump: false })}
            onMouseLeave={() => onChange({ jump: false })}
            className={`w-16 h-16 rounded-full font-arcade text-sm border-2 transition-transform ${
              controls.jump
                ? 'bg-blue-500 text-white border-blue-200 scale-95'
                : 'bg-blue-600 text-white border-blue-400'
            }`}
          >
            A
          </button>
          <span className="text-[10px] text-slate-200 font-semibold">Pular</span>
        </div>
      </div>
    </div>
  );
};
