/**
 * Ant Colony - RTS Research Queue Panel (3 Slots Max)
 * Displays active research progress bar + 3 forged sockets.
 * Clicking any queued slot cancels it and refunds 100% of its food cost.
 */

import React from 'react';
import { ResearchQueueItem, QueenUpgradeId, BuildingUpgradeId } from '../game/types';
import {
  Swords,
  Shield,
  HeartPulse,
  Zap,
  Wind,
  Droplets,
  Heart,
  Crosshair,
  Package,
  Sprout,
  Users,
  Link2,
  X,
} from 'lucide-react';

interface ResearchQueuePanelProps {
  queue: ResearchQueueItem[];
  onCancel: (index: number) => void;
  title?: string;
  accent?: 'gold' | 'sky';
  emptyLabel?: string;
  compact?: boolean;
}

export function renderUpgradeIcon(
  upgradeId: QueenUpgradeId | BuildingUpgradeId,
  className = 'w-4 h-4'
): React.ReactNode {
  switch (upgradeId) {
    case 'meleeDamageLevel':
    case 'turretDamageLevel':
      return <Swords className={className} />;
    case 'globalArmorLevel':
    case 'defenseGuardLevel':
      return <Shield className={className} />;
    case 'unitRegenLevel':
    case 'turretRegenLevel':
    case 'buildingRegenLevel':
      return <HeartPulse className={className} />;
    case 'queenEnergyRegenLevel':
      return <Zap className={className} />;
    case 'soldierSpeedLevel':
      return <Wind className={className} />;
    case 'spitterDamageLevel':
      return <Droplets className={className} />;
    case 'titanHpLevel':
    case 'turretHpLevel':
      return <Heart className={className} />;
    case 'turretRangeLevel':
      return <Crosshair className={className} />;
    case 'harvesterProductionLevel':
      return <Sprout className={className} />;
    case 'storageWorkerLevel':
      return <Users className={className} />;
    case 'storageTierLevel':
      return <Package className={className} />;
    case 'supportMitigationLevel':
      return <Shield className={className} />;
    case 'supportLinkLevel':
      return <Link2 className={className} />;
  }
}

export function getUpgradeShortLabel(upgradeId: QueenUpgradeId | BuildingUpgradeId): string {
  switch (upgradeId) {
    case 'meleeDamageLevel':
    case 'turretDamageLevel':
      return 'Dégâts';
    case 'globalArmorLevel':
      return 'Armure';
    case 'unitRegenLevel':
    case 'turretRegenLevel':
    case 'buildingRegenLevel':
      return 'Régén.';
    case 'queenEnergyRegenLevel':
      return 'Énergie';
    case 'soldierSpeedLevel':
      return 'Vitesse';
    case 'spitterDamageLevel':
      return 'Acide';
    case 'titanHpLevel':
      return 'PV Tit.';
    case 'turretHpLevel':
      return 'PV';
    case 'turretRangeLevel':
      return 'Portée';
    case 'defenseGuardLevel':
      return 'Gardes';
    case 'harvesterProductionLevel':
      return 'Prod.';
    case 'storageWorkerLevel':
      return 'Porteur';
    case 'storageTierLevel':
      return 'Stock';
    case 'supportMitigationLevel':
      return 'Bouclier';
    case 'supportLinkLevel':
      return 'Liens';
  }
}

export const ResearchQueuePanel: React.FC<ResearchQueuePanelProps> = ({
  queue,
  onCancel,
  title = 'File de Recherche',
  accent = 'gold',
  emptyLabel = 'Aucune recherche',
  compact = false,
}) => {
  const active = queue[0] ?? null;
  const pct = active
    ? Math.max(0, Math.min(100, (1 - active.remaining / Math.max(1, active.duration)) * 100))
    : 0;
  const accentText = accent === 'sky' ? 'text-sky-300' : 'text-amber-300';
  const barGradient =
    accent === 'sky'
      ? 'bg-gradient-to-r from-sky-600 via-cyan-400 to-sky-200'
      : 'bg-gradient-to-r from-amber-700 via-amber-400 to-yellow-200';

  return (
    <div
      className={`flex flex-col justify-between gap-2 ${
        compact ? 'pt-2 border-t border-amber-900/40' : 'pl-3 border-l border-amber-900/45 h-full'
      }`}
    >
      {/* Header + Count */}
      <div className="flex items-center justify-between gap-2">
        <span className={`font-display text-[10px] font-bold tracking-[0.14em] uppercase ${accentText}`}>
          {title}
        </span>
        <span className="df-kbd px-1.5 py-0.5 rounded text-[9px] font-mono tabular-nums text-stone-300">
          {queue.length}/3
        </span>
      </div>

      {/* Active Research Progress */}
      {active ? (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono">
            <span className="text-amber-100 font-semibold truncate">
              {active.name} <span className={accentText}>Niv.{active.targetLevel}</span>
            </span>
            <span className={`font-bold tabular-nums shrink-0 ${accentText}`}>
              {Math.ceil(active.remaining)}s
            </span>
          </div>
          <div className="df-hud-bar w-full h-2 rounded-full overflow-hidden">
            <div
              className={`h-full transition-[width] duration-150 ${barGradient}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center h-[26px] text-[10px] font-mono text-stone-500">
          {emptyLabel}
        </div>
      )}

      {/* 3 Forged Queue Slots */}
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((slotIdx) => {
          const item = queue[slotIdx];
          if (!item) {
            return (
              <div
                key={slotIdx}
                className="df-queue-slot h-[50px] flex flex-col items-center justify-center text-[10px] font-mono text-stone-600/80 select-none"
                aria-label={`Emplacement recherche ${slotIdx + 1} vide`}
              >
                <span>{slotIdx + 1}</span>
              </div>
            );
          }
          const isCurrent = slotIdx === 0;
          return (
            <button
              key={item.id}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCancel(slotIdx);
              }}
              className={`group df-queue-slot df-queue-slot-filled h-[50px] px-1 py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer relative overflow-hidden ${
                isCurrent ? 'border-amber-400/90' : ''
              }`}
              title={`Cliquer pour annuler ${item.name} Niv.${item.targetLevel} (+${item.costFood} N remboursés)`}
              aria-label={`Annuler ${item.name} niveau ${item.targetLevel}`}
            >
              {/* Top-right level badge / hover cancel icon */}
              <span className="absolute top-0.5 right-1 text-[8px] font-mono font-bold text-amber-300 group-hover:hidden">
                N{item.targetLevel}
              </span>
              <span className="absolute top-0.5 right-0.5 hidden group-hover:flex items-center justify-center w-3.5 h-3.5 rounded bg-rose-900/90 text-rose-200">
                <X className="w-2.5 h-2.5" />
              </span>

              <span className={accent === 'sky' ? 'text-sky-300' : 'text-amber-200'}>
                {renderUpgradeIcon(item.upgradeId, 'w-3.5 h-3.5')}
              </span>
              <span className="text-[9px] font-mono font-semibold text-stone-200 leading-tight truncate max-w-full">
                {getUpgradeShortLabel(item.upgradeId)}
              </span>

              {/* Subtle bottom progress underline on active slot */}
              {isCurrent && (
                <span
                  className={`absolute bottom-0 left-0 h-[2px] ${barGradient}`}
                  style={{ width: `${pct}%` }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
