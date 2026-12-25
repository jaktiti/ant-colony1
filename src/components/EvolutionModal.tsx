/**
 * Ant Colony - StarCraft II Arcade Sim
 * Evolution Chamber & Genetic Upgrades Modal
 * Categorized by Unit: Reine, Ouvrière, Soldat, Cracheur, Titan, Tourelle, Défense
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Dna,
  Shield,
  Swords,
  Zap,
  Pickaxe,
  Sparkles,
  Crown,
  Crosshair,
  Flame,
  Layers,
} from 'lucide-react';
import { UpgradesState, ColonyResources, QueenType } from '../game/types';
import { UPGRADE_CONFIGS, getUpgradeCost, UpgradeCategory } from '../game/rules';
import { AntColonyEngine } from '../game/engine';

interface EvolutionModalProps {
  engine: AntColonyEngine | null;
  upgrades: UpgradesState;
  resources: ColonyResources;
  initialTab?: UpgradeCategory | 'all';
  queenType?: QueenType;
  onClose: () => void;
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  engine,
  upgrades,
  resources,
  initialTab = 'queen',
  queenType = 'standard',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<UpgradeCategory | 'all'>(initialTab);
  const isFireQueen = queenType === 'fire';

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const categories: Array<{ id: UpgradeCategory | 'all'; label: string; icon: React.ReactNode }> = [
    { id: 'queen', label: isFireQueen ? '🔥 Reine Fire' : '👑 Reine', icon: <Crown className="w-3.5 h-3.5 text-amber-400" /> },
    { id: 'worker', label: '🐜 Ouvrière', icon: <Pickaxe className="w-3.5 h-3.5 text-emerald-400" /> },
    { id: 'soldier', label: '⚔️ Soldat', icon: <Swords className="w-3.5 h-3.5 text-rose-400" /> },
    { id: 'spitter', label: '🧪 Cracheur', icon: <Zap className="w-3.5 h-3.5 text-lime-400" /> },
    { id: 'titan', label: isFireQueen ? '☄️ Titan Cracheur' : '🛡️ Titan', icon: <Shield className="w-3.5 h-3.5 text-indigo-400" /> },
    { id: 'turret', label: '🏰 Tourelle', icon: <Crosshair className="w-3.5 h-3.5 text-sky-400" /> },
    { id: 'defense', label: '🕸️ Défense', icon: <Layers className="w-3.5 h-3.5 text-purple-400" /> },
    { id: 'all', label: '🔬 Toutes', icon: <Dna className="w-3.5 h-3.5 text-amber-300" /> },
  ];

  const filteredUpgrades =
    activeTab === 'all'
      ? UPGRADE_CONFIGS
      : UPGRADE_CONFIGS.filter((u) => u.category === activeTab);

  const getIconForUpgrade = (id: keyof UpgradesState) => {
    switch (id) {
      case 'queenDamageLevel':
      case 'soldierDamageLevel':
      case 'titanDamageLevel':
        return <Swords className="w-4 h-4 text-rose-400" />;
      case 'queenHpLevel':
      case 'workerArmorLevel':
      case 'soldierArmorLevel':
      case 'titanArmorLevel':
      case 'turretHpLevel':
        return <Shield className="w-4 h-4 text-indigo-400" />;
      case 'queenRegenLevel':
      case 'turretRegenLevel':
        return <Sparkles className="w-4 h-4 text-emerald-400" />;
      case 'queenEnergyRegenLevel':
        return <Zap className="w-4 h-4 text-cyan-400" />;
      case 'diggingSpeedLevel':
      case 'workerHarvestSpeedLevel':
        return <Pickaxe className="w-4 h-4 text-amber-400" />;
      case 'workerSpeedLevel':
      case 'soldierAttackSpeedLevel':
      case 'spitterAttackSpeedLevel':
        return <Flame className="w-4 h-4 text-orange-400" />;
      case 'spitterDamageLevel':
        return <Zap className="w-4 h-4 text-lime-400" />;
      case 'spitterRangeLevel':
      case 'turretRangeLevel':
        return <Crosshair className="w-4 h-4 text-sky-400" />;
      case 'turretDamageLevel':
        return <Crosshair className="w-4 h-4 text-sky-400" />;
      case 'defenseSlowUpgrade':
        return <Layers className="w-4 h-4 text-purple-400" />;
      case 'combatProductionSpeedLevel':
        return <Flame className="w-4 h-4 text-rose-400" />;
      default:
        return <Dna className="w-4 h-4 text-amber-400" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 select-none p-3 md:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#100b08] border-2 border-amber-700/80 rounded-xl shadow-2xl p-4 md:p-6 text-amber-50 relative max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b border-amber-900/60 pb-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-950/60 border border-amber-700/60 rounded">
              <Dna className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-black tracking-wider uppercase text-amber-300">
                CHAMBRE D'ÉVOLUTION & MUTATIONS
              </h2>
              <p className="text-xs font-mono text-neutral-400">
                Arbre génétique classé par unité : Reine, Ouvrière, Soldat, Cracheur, Titan, Tourelle et Défense.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-amber-300 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Resources tracker */}
        <div className="flex gap-4 mb-3 p-2 bg-neutral-900/80 border border-neutral-800 rounded font-mono text-xs">
          <div>
            <span className="text-neutral-400">Nourriture disponible : </span>
            <span className="font-bold text-emerald-400 text-sm">{Math.round(resources.food)}</span>
          </div>
          <div>
            <span className="text-neutral-400">Larves : </span>
            <span className="font-bold text-pink-400 text-sm">{resources.larvae} / {resources.maxLarvae}</span>
          </div>
          <div>
            <span className="text-neutral-400">Population : </span>
            <span className="font-bold text-amber-300 text-sm">{resources.population} / {resources.maxPopulation}</span>
          </div>
        </div>

        {/* Unit Tabs */}
        <div className="flex overflow-x-auto gap-1.5 mb-3 pb-2 border-b border-neutral-800 font-mono text-xs shrink-0 whitespace-nowrap">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveTab(cat.id)}
              className={`px-2.5 py-1.5 rounded border transition-colors cursor-pointer flex items-center gap-1 shrink-0 ${
                activeTab === cat.id
                  ? 'bg-amber-600 text-neutral-950 font-bold border-amber-500 shadow-md'
                  : 'bg-neutral-900 text-neutral-400 hover:text-amber-200 border-neutral-800 hover:border-neutral-700'
              }`}
            >
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        {/* Upgrades List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 overflow-y-auto pr-1">
          {filteredUpgrades.map((upgrade) => {
            const currentLevel =
              typeof upgrades[upgrade.id] === 'boolean'
                ? upgrades[upgrade.id] ? 1 : 0
                : (upgrades[upgrade.id] as number) || 0;
            const isMax = currentLevel >= upgrade.maxLevel;
            const cost = getUpgradeCost(upgrade, currentLevel);
            const canAfford = resources.food >= cost.food && !isMax;

            return (
              <div
                key={upgrade.id}
                className="p-3 bg-neutral-900/90 border border-neutral-800 hover:border-amber-900/50 rounded flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex justify-between items-start mb-1">
                    <div className="flex items-center gap-2">
                      {getIconForUpgrade(upgrade.id)}
                      <h4 className="font-bold text-xs md:text-sm text-neutral-200">{upgrade.name}</h4>
                    </div>
                    {/* Level Badge */}
                    <span className="px-2 py-0.5 bg-neutral-800 border border-neutral-700 rounded text-[10px] font-mono font-bold text-amber-400 shrink-0">
                      NIV {currentLevel} / {upgrade.maxLevel}
                    </span>
                  </div>

                  <p className="text-[11px] text-neutral-400 mb-2 leading-relaxed">{upgrade.description}</p>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-neutral-800/80 mt-1">
                  {isMax ? (
                    <span className="text-xs font-mono font-bold text-emerald-400">MUTATION MAXIMALE</span>
                  ) : (
                    <div className="text-xs font-mono">
                      <span className="text-neutral-400">Coût: </span>
                      <span className={resources.food >= cost.food ? 'text-emerald-400 font-bold' : 'text-red-400'}>
                        {cost.food} Nourriture
                      </span>
                    </div>
                  )}

                  {!isMax && (
                    <button
                      onClick={() => engine?.purchaseUpgrade(upgrade.id)}
                      disabled={!canAfford}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:pointer-events-none text-neutral-950 font-bold text-xs font-mono rounded cursor-pointer transition-colors flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Rechercher</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
