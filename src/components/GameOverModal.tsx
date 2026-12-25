/**
 * Ant Colony - StarCraft II Arcade Sim
 * Game Over (Defeat) Modal with Run Snapshot Stats
 */

import React from 'react';
import { Skull, RotateCcw, Home, Trophy, Bug, Sparkles, Swords } from 'lucide-react';
import { RunStats } from '../game/types';
import { calculateScore } from '../game/rules';

interface GameOverModalProps {
  stats: RunStats;
  onTryAgain: () => void;
  onReturnTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  onTryAgain,
  onReturnTitle,
}) => {
  const finalScore = calculateScore({
    enemiesDefeated: stats.enemiesDefeated,
    antsHatched: stats.antsHatched,
    foodGathered: stats.foodGathered,
    dirtExcavated: stats.dirtExcavated,
    wavesCleared: stats.wavesCleared,
    queenSurvived: false,
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 select-none p-4">
      <div className="w-full max-w-lg bg-neutral-950 border-2 border-red-900 rounded-lg shadow-2xl p-6 text-amber-50">
        <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-red-950/80 border-2 border-red-600 flex items-center justify-center text-red-500 shadow-[0_0_20px_rgba(239,68,68,0.4)]">
          <Skull className="w-8 h-8" />
        </div>

        <h2 className="text-3xl font-black tracking-wider uppercase text-center text-red-500 mb-1">
          LA REINE EST MORTE
        </h2>
        <p className="text-xs font-mono text-center text-neutral-400 mb-6">
          La colonie s'est effondrée sous les assauts des prédateurs.
        </p>

        {/* Final Score Banner */}
        <div className="p-3 bg-neutral-900/90 border border-neutral-800 rounded text-center mb-4">
          <span className="text-xs font-mono text-neutral-400 block mb-1">SCORE FINAL DE LA COLONIE</span>
          <span className="text-3xl font-black font-mono text-amber-400 tabular-nums">
            {finalScore.toLocaleString()} PTS
          </span>
        </div>

        {/* Classement de Fin de Partie (Leaderboard) */}
        {stats.leaderboard && stats.leaderboard.length > 0 && (
          <div className="mb-4 bg-neutral-900/90 border border-red-900/50 rounded-lg p-2.5 text-xs font-mono">
            <div className="flex items-center justify-between mb-2 pb-1 border-b border-neutral-800">
              <span className="font-bold text-amber-300 uppercase flex items-center gap-1.5 text-[11px]">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Classement Final de la Partie</span>
              </span>
              <span className="text-[10px] text-neutral-400">Économie & Armée</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="text-[10px] text-neutral-400 border-b border-neutral-800/80">
                    <th className="py-1 px-1 font-semibold">Rang</th>
                    <th className="py-1 px-1 font-semibold">Colonie</th>
                    <th className="py-1 px-1 font-semibold text-center" title="Bâtiments construits">🏗️ Bât.</th>
                    <th className="py-1 px-1 font-semibold text-center" title="Nourriture récoltée">🌾 Éco</th>
                    <th className="py-1 px-1 font-semibold text-center" title="Unités produites">🐜 Unités</th>
                    <th className="py-1 px-1 font-semibold text-right">🏆 Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/50">
                  {stats.leaderboard.map((entry) => (
                    <tr
                      key={entry.rank + entry.pseudo}
                      className={`${entry.isPlayer ? 'bg-amber-500/10 font-bold text-amber-200' : 'text-neutral-300'}`}
                    >
                      <td className="py-1.5 px-1 whitespace-nowrap">
                        {entry.rank === 1 ? '🥇 #1' : entry.rank === 2 ? '🥈 #2' : `#${entry.rank}`}
                      </td>
                      <td className="py-1.5 px-1 whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              entry.team === 'blue'
                                ? 'bg-blue-500'
                                : entry.team === 'green'
                                ? 'bg-emerald-500'
                                : entry.team === 'purple'
                                ? 'bg-purple-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          <span className="truncate max-w-[100px]">{entry.pseudo}</span>
                          {entry.isPlayer && (
                            <span className="text-[9px] px-1 bg-amber-950 border border-amber-600 rounded text-amber-300">
                              MOI
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-1.5 px-1 text-center tabular-nums text-neutral-200">{entry.buildingsConstructed}</td>
                      <td className="py-1.5 px-1 text-center tabular-nums text-emerald-300">{Math.round(entry.economyGathered)}</td>
                      <td className="py-1.5 px-1 text-center tabular-nums text-sky-300">{entry.unitsProduced}</td>
                      <td className="py-1.5 px-1 text-right font-black tabular-nums text-amber-400">{entry.score.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Run Stats Tiles */}
        <div className="grid grid-cols-2 gap-2 mb-5 text-xs font-mono">
          <div className="p-2 bg-neutral-900/60 border border-neutral-800 rounded flex items-center gap-2">
            <Swords className="w-3.5 h-3.5 text-red-400" />
            <div>
              <span className="text-neutral-500 block text-[9px]">INTRUS ÉLIMINÉS</span>
              <span className="font-bold text-neutral-200 tabular-nums">{stats.enemiesDefeated}</span>
            </div>
          </div>

          <div className="p-2 bg-neutral-900/60 border border-neutral-800 rounded flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            <div>
              <span className="text-neutral-500 block text-[9px]">BÂTIMENTS CONSTRUITS</span>
              <span className="font-bold text-neutral-200 tabular-nums">{stats.buildingsConstructed || 0}</span>
            </div>
          </div>

          <div className="p-2 bg-neutral-900/60 border border-neutral-800 rounded flex items-center gap-2">
            <Bug className="w-3.5 h-3.5 text-emerald-400" />
            <div>
              <span className="text-neutral-500 block text-[9px]">FOURMIS PRODUITES</span>
              <span className="font-bold text-neutral-200 tabular-nums">{stats.antsHatched}</span>
            </div>
          </div>

          <div className="p-2 bg-neutral-900/60 border border-neutral-800 rounded flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <div>
              <span className="text-neutral-500 block text-[9px]">NOURRITURE RÉCOLTÉE</span>
              <span className="font-bold text-neutral-200 tabular-nums">{Math.round(stats.foodGathered)}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          <button
            data-start="true"
            onClick={onTryAgain}
            className="w-full py-3 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-neutral-950 font-black tracking-wider uppercase rounded text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Fonder une nouvelle fourmilière</span>
          </button>

          <button
            onClick={onReturnTitle}
            className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-neutral-200 font-bold uppercase rounded text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Retour à l'écran titre</span>
          </button>
        </div>
      </div>
    </div>
  );
};
