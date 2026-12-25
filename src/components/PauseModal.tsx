/**
 * Ant Colony - StarCraft II Arcade Sim
 * Pause Modal
 */

import React from 'react';
import { Play, RotateCcw, Home, HelpCircle } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 select-none p-4">
      <div className="w-full max-w-md bg-neutral-950 border-2 border-amber-800 rounded-lg shadow-2xl p-6 text-amber-50">
        <h2 className="text-2xl font-black tracking-wider uppercase text-center text-amber-400 mb-2">
          PARTIE EN PAUSE
        </h2>
        <p className="text-xs font-mono text-center text-neutral-400 mb-6">
          La fourmilière attend vos ordres.
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col gap-3 mb-6">
          <button
            onClick={onResume}
            className="w-full py-3 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-neutral-950 font-black tracking-wider uppercase rounded text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Reprendre la partie</span>
          </button>

          <button
            onClick={onRestart}
            className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 font-bold uppercase rounded text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Recommencer la mission</span>
          </button>

          <button
            onClick={onReturnTitle}
            className="w-full py-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-neutral-200 font-bold uppercase rounded text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            <span>Retour au menu principal</span>
          </button>
        </div>

        {/* Controls Quick Reference */}
        <div className="p-3 bg-neutral-900/60 border border-neutral-800 rounded text-xs font-mono text-neutral-400">
          <div className="flex items-center gap-1.5 text-amber-400 font-bold mb-2">
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Commandes de Jeu :</span>
          </div>
          <div className="text-[11px] text-amber-300/90 mb-2 font-sans">
            📱 <strong>Mobile & Tactile :</strong> 1 doigt pour donner un ordre / creuser un mur · 2 doigts pour naviguer & pincer pour zoomer · Boutons d'actions rapides sur le côté.
          </div>
          <div className="grid grid-cols-2 gap-1 text-[11px] text-neutral-400">
            <div><span className="text-neutral-200">[Q]</span> Ouvrière (20 N)</div>
            <div><span className="text-neutral-200">[W]</span> Soldat (45 N)</div>
            <div><span className="text-neutral-200">[E]</span> Cracheuse (55 N)</div>
            <div><span className="text-neutral-200">[R]</span> Titan (110 N)</div>
            <div><span className="text-neutral-200">[D]</span> Coup Mur Reine</div>
            <div><span className="text-neutral-200">[A]</span> Toute l'armée</div>
            <div><span className="text-neutral-200">[Espace]</span> Centrer Reine</div>
            <div><span className="text-neutral-200">[T]</span> Évolutions</div>
          </div>
        </div>
      </div>
    </div>
  );
};
