/**
 * Ant Colony - StarCraft II Arcade Sim
 * Pause Modal
 */

import React from 'react';
import { Play, RotateCcw, Home, Settings } from 'lucide-react';
import { FantasyButton } from './FantasyButton';

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenSettings,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 select-none p-4">
      <div className="df-panel w-full max-w-md rounded-xl p-6 text-amber-50">
        <h2 className="font-display text-2xl font-black tracking-[0.1em] uppercase text-center text-amber-200 mb-1.5">
          Partie en pause
        </h2>
        <p className="text-xs font-mono text-center text-stone-400 mb-6">
          La fourmilière attend vos ordres.
        </p>

        {/* Dark Fantasy Forged Action Buttons */}
        <div className="flex flex-col gap-3">
          <FantasyButton
            variant="gold"
            size="lg"
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={onResume}
            className="w-full"
          >
            Reprendre la partie
          </FantasyButton>

          <FantasyButton
            variant="iron"
            size="md"
            data-testid="pause-settings-btn"
            icon={<Settings className="w-4 h-4" />}
            onClick={onOpenSettings}
            className="w-full"
          >
            Paramètres
          </FantasyButton>

          <FantasyButton
            variant="iron"
            size="md"
            icon={<RotateCcw className="w-4 h-4" />}
            onClick={onRestart}
            className="w-full"
          >
            Recommencer la mission
          </FantasyButton>

          <FantasyButton
            variant="iron"
            size="sm"
            icon={<Home className="w-4 h-4" />}
            onClick={onReturnTitle}
            className="w-full"
          >
            Retour au menu principal
          </FantasyButton>
        </div>
      </div>
    </div>
  );
};
