/**
 * Ant Colony - StarCraft II Arcade Sim
 * Victory Modal with Full Mastery Metrics
 */

import React from 'react';
import { Crown, RotateCcw, Home, Trophy, Bug, Sparkles, Swords, Clock } from 'lucide-react';
import { RunStats } from '../game/types';
import { calculateScore } from '../game/rules';

interface VictoryModalProps {
  stats: RunStats;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
  onContinueEndless?: () => void;
}

export const VictoryModal: React.FC<VictoryModalProps> = ({
  stats,
  onPlayAgain,
  onReturnTitle,
  onContinueEndless,
}) => {
  const finalScore = calculateScore({
    enemiesDefeated: stats.enemiesDefeated,
    antsHatched: stats.antsHatched,
    foodGathered: stats.foodGathered,
    dirtExcavated: stats.dirtExcavated,
    wavesCleared: 10,
    queenSurvived: true,
  });

  const minutes = Math.floor(stats.elapsedTime / 60);
  const seconds = Math.floor(stats.elapsedTime % 60);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 select-none p-4">
      <div className="w-full max-w-lg bg-neutral-950 border-2 border-amber-500 rounded-lg shadow-2xl p-6 text-amber-50 relative overflow-hidden">
        {/* Victory Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-32 bg-amber-500/20 blur-3xl pointer-events-none" />

        <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-amber-950/80 border-2 border-amber-400 flex items-center justify-center text-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.5)]">
          <Crown className="w-9 h-9" />
        </div>

        <h2 className="text-3xl font-black tracking-wider uppercase text-center text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-amber-600 mb-1">
          COLONIE TRIOMPHANTE !
        </h2>
        <p className="text-xs font-mono text-center text-amber-300/80 mb-6">
          La Reine a repoussé l'invasion suprême des prédateurs et règne sur le monde souterrain.
        </p>

        {/* Final Score Banner */}
        <div className="p-3 bg-neutral-900/90 border border-amber-800/80 rounded text-center mb-4 shadow-lg">
          <span className="text-xs font-mono text-neutral-400 block mb-1">SCORE DE MAÎTRISE SUPRÊME</span>
          <span className="text-3xl font-black font-mono text-amber-400 tabular-nums">
            {finalScore.toLocaleString()} PTS
          </span>
        </div>

        {/* Classement de Fin de Partie (Leaderboard) */}
        {stats.leaderboard && stats.leaderboard.length > 0 && (
          <div className="mb-4 bg-neutral-900/90 border border-amber-500/40 rounded-lg p-2.5 text-xs font-mono shadow-md">
            <div className="flex items-center justify-between mb-2 pb-1 border-b border-amber-900/40">
              <span className="font-bold text-amber-300 uppercase flex items-center gap-1.5 text-[11px]">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Classement Final de la Partie</span>
              </span>
              <span className="text-[10px] text-amber-400/80">Victoire & Performances</span>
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
                      className={`${entry.isPlayer ? 'bg-amber-500/15 font-bold text-amber-200' : 'text-neutral-300'}`}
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
              <span className="text-neutral-500 block text-[9px]">PRÉDATEURS ANÉANTIS</span>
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
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <div>
              <span className="text-neutral-500 block text-[9px]">TEMPS DE CAMPAGNE</span>
              <span className="font-bold text-neutral-200 tabular-nums">
                {minutes}m {seconds.toString().padStart(2, '0')}s
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2.5">
          {onContinueEndless && (
            <button
              onClick={onContinueEndless}
              className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-amber-50 font-black tracking-wider uppercase rounded text-sm flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(168,85,247,0.4)] border border-purple-400/50"
            >
              <Sparkles className="w-4 h-4 text-purple-200" />
              <span>Continuer en Mode Infini (Sans Fin)</span>
            </button>
          )}

          <button
            data-start="true"
            onClick={onPlayAgain}
            className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-neutral-950 font-black tracking-wider uppercase rounded text-sm flex items-center justify-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(245,158,11,0.4)]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Rejouer une partie</span>
          </button>

          <button
            onClick={onReturnTitle}
            className="w-full py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-neutral-200 font-bold uppercase rounded text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Menu principal</span>
          </button>
        </div>
      </div>
    </div>
  );
};
