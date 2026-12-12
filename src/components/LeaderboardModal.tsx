/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Trash2, Trophy, X } from 'lucide-react';
import { clearHighScores, getHighScores, ScoreEntry } from '../game/scoreboard.ts';

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ isOpen, onClose }) => {
  const [scores, setScores] = useState<ScoreEntry[]>(() => getHighScores());

  React.useEffect(() => {
    if (isOpen) {
      setScores(getHighScores());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClear = () => {
    clearHighScores();
    setScores([]);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-[#111827] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">Placar de Recordes</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {scores.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">
              Nenhum recorde registrado ainda. Complete um Ato ou encerre uma partida para salvar sua pontuação.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Jogador</th>
                  <th className="py-2 pr-3">Zona</th>
                  <th className="py-2 pr-3 text-right">Anéis</th>
                  <th className="py-2 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-sm">
                {scores.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-slate-900/50">
                    <td className="py-2.5 pr-3 font-tabular text-amber-400 font-bold">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-white">
                      {entry.name}
                      <span className="ml-2 text-xs text-slate-400 capitalize">
                        ({entry.character})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-300">{entry.zone}</td>
                    <td className="py-2.5 pr-3 text-right font-tabular text-amber-300">
                      {entry.rings}
                    </td>
                    <td className="py-2.5 text-right font-tabular font-bold text-white">
                      {entry.score.toLocaleString('pt-BR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-between bg-slate-950/60">
          <button
            type="button"
            onClick={handleClear}
            disabled={scores.length === 0}
            className="px-3 py-1.5 rounded-md text-xs text-red-400 hover:bg-red-950/50 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Limpar Histórico</span>
          </button>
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
