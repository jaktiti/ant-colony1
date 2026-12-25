/**
 * Ant Colony - StarCraft II Arcade Sim
 * Subterranean Command Console HUD (Desktop + Mobile/Touch)
 * High-contrast obsidian & chitin interface with zero mid-screen clutter,
 * conflict-free RTS hotkeys, 1-button-per-unit caste selection, and collapsible build deck.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  ColonyResources,
  WaveInfo,
  AntEntity,
  BuildingEntity,
  UpgradesState,
  GameMode,
  QueenType,
  AntCaste,
} from '../game/types';
import { AntColonyEngine } from '../game/engine';
import {
  BUILDING_CONFIGS,
  UPGRADE_CONFIGS,
  getUpgradeCost,
  UpgradeCategory,
  getStealthUpgradeCost,
  getPassiveUpgradeCost,
  getBuildingAntUpgradeCost,
} from '../game/rules';
import { Minimap } from './Minimap';
import {
  Volume2,
  VolumeX,
  Pause,
  Shield,
  Swords,
  Zap,
  Crown,
  Flame,
  Hammer,
  AlertTriangle,
  Crosshair,
  Hand,
  BoxSelect,
  Plus,
  Minus,
  MousePointerClick,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Flag,
  Maximize,
  Minimize,
  Eye,
  EyeOff,
  ListOrdered,
  Keyboard,
  OctagonX,
  Focus,
  Trash2,
  X,
  Bug,
  Pickaxe,
  Dna,
  Navigation,
  Repeat,
  Video,
} from 'lucide-react';

interface HUDProps {
  engine: AntColonyEngine | null;
  resources: ColonyResources;
  wave: WaveInfo;
  selectedAnts: AntEntity[];
  selectedBuilding: BuildingEntity | null;
  upgrades: UpgradesState;
  queenHp: number;
  maxQueenHp: number;
  queenEnergy: number;
  maxQueenEnergy: number;
  stealthHarvesterCount: number;
  passiveHarvesterCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenEvolution: (tab?: UpgradeCategory | 'all') => void;
  showControlsHelp?: boolean;
  onToggleControlsHelp?: () => void;
  gameMode?: GameMode;
  playerTeam?: 'red' | 'blue' | 'green' | 'purple';
  ctfScores?: Record<string, number>;
  flagCarrierTeam?: string | null;
  pvpQueens?: Array<{
    id?: string;
    team: string;
    name: string;
    hp: number;
    maxHp: number;
    isAlive: boolean;
    isPlayer: boolean;
  }>;
  queenType?: QueenType;
  commandCursor?: 'attack_move' | 'patrol' | 'move' | null;
  pendingBuildsCount?: number;
  controlGroups?: Record<number, number>;
}

const TEAM_COLORS: Record<string, { label: string; text: string; bg: string; border: string }> = {
  red: { label: 'Rouge', text: 'text-rose-400', bg: 'bg-rose-500', border: 'border-rose-500/60' },
  blue: { label: 'Bleue', text: 'text-sky-400', bg: 'bg-sky-500', border: 'border-sky-500/60' },
  green: { label: 'Verte', text: 'text-emerald-400', bg: 'bg-emerald-500', border: 'border-emerald-500/60' },
  purple: { label: 'Violette', text: 'text-purple-400', bg: 'bg-purple-500', border: 'border-purple-500/60' },
};

const CASTE_META: Record<
  AntCaste,
  { label: string; fireLabel?: string; color: string; border: string; activeBg: string }
> = {
  worker: {
    label: 'Ouvrière',
    color: 'text-emerald-300',
    border: 'border-emerald-700/60',
    activeBg: 'bg-emerald-950/80 border-emerald-400/90 text-emerald-100',
  },
  soldier: {
    label: 'Soldat',
    color: 'text-rose-300',
    border: 'border-rose-700/60',
    activeBg: 'bg-rose-950/80 border-rose-400/90 text-rose-100',
  },
  spitter: {
    label: 'Cracheuse',
    color: 'text-lime-300',
    border: 'border-lime-700/60',
    activeBg: 'bg-lime-950/80 border-lime-400/90 text-lime-100',
  },
  titan: {
    label: 'Titan',
    fireLabel: 'Titan Cracheur',
    color: 'text-indigo-300',
    border: 'border-indigo-700/60',
    activeBg: 'bg-indigo-950/80 border-indigo-400/90 text-indigo-100',
  },
  queen: {
    label: 'Reine',
    fireLabel: 'Reine de Feu',
    color: 'text-amber-300',
    border: 'border-amber-600/70',
    activeBg: 'bg-amber-950/80 border-amber-400/90 text-amber-100',
  },
  temp_guard: {
    label: 'Garde',
    color: 'text-purple-300',
    border: 'border-purple-700/60',
    activeBg: 'bg-purple-950/80 border-purple-400/90 text-purple-100',
  },
};

export const HUD: React.FC<HUDProps> = ({
  engine,
  resources,
  wave,
  selectedAnts,
  selectedBuilding,
  upgrades,
  queenHp,
  maxQueenHp,
  queenEnergy,
  maxQueenEnergy,
  stealthHarvesterCount,
  passiveHarvesterCount,
  isMuted,
  onToggleMute,
  onPause,
  onOpenEvolution,
  showControlsHelp = false,
  onToggleControlsHelp,
  gameMode = 'waves',
  playerTeam = 'red',
  ctfScores = { red: 0, blue: 0, green: 0, purple: 0 },
  flagCarrierTeam = null,
  pvpQueens = [],
  queenType = 'standard',
  commandCursor = null,
  pendingBuildsCount = 0,
  controlGroups = {},
}) => {
  const isFireQueen = queenType === 'fire';
  const [touchMode, setTouchMode] = useState<'action' | 'select' | 'pan'>('action');
  const [isBuildDeckOpen, setIsBuildDeckOpen] = useState<boolean>(true);
  const [mobileTab, setMobileTab] = useState<'build' | 'selection' | 'units' | 'minimap'>('build');
  const [isMobileDockCollapsed, setIsMobileDockCollapsed] = useState<boolean>(false);
  const [showMobileMinimap, setShowMobileMinimap] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isFogActive, setIsFogActive] = useState<boolean>(engine?.isFogOfWarEnabled ?? true);
  const [cameraPreset, setCameraPreset] = useState<'tactical' | 'cinematic'>(
    engine?.getCameraViewPreset?.() ?? 'tactical'
  );
  const [isShiftQueueActive, setIsShiftQueueActive] = useState<boolean>(false);
  const lastCasteClickRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });

  // Sync fullscreen status
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Sync shift queue indicator on keydown/keyup
  useEffect(() => {
    const onShiftDown = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') setIsShiftQueueActive(true);
    };
    const onShiftUp = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        setIsShiftQueueActive(engine?.isShiftActive ?? false);
      }
    };
    window.addEventListener('keydown', onShiftDown);
    window.addEventListener('keyup', onShiftUp);
    return () => {
      window.removeEventListener('keydown', onShiftDown);
      window.removeEventListener('keyup', onShiftUp);
    };
  }, [engine]);

  // Auto-switch mobile tab when selecting a building or ant
  useEffect(() => {
    if (selectedBuilding || selectedAnts.length > 0) {
      setMobileTab('selection');
    }
  }, [selectedBuilding?.id, selectedAnts.length]);

  const blurThen = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen restriction inside sandboxed iframe
    }
  };

  const toggleFog = () => {
    if (!engine) return;
    engine.isFogOfWarEnabled = !engine.isFogOfWarEnabled;
    setIsFogActive(engine.isFogOfWarEnabled);
  };

  const toggleCameraAngle = () => {
    if (!engine) return;
    const next = engine.toggleCameraViewPreset();
    setCameraPreset(next);
  };

  const handleToggleShift = () => {
    if (!engine) return;
    const next = engine.toggleShiftQueue();
    setIsShiftQueueActive(next);
  };

  const handleTouchModeChange = (mode: 'action' | 'select' | 'pan') => {
    setTouchMode(mode);
    engine?.setTouchMode(mode);
  };

  // Dedicated caste selector button handler (click = select, double-click = select + center camera!)
  const handleSelectCasteButton = (caste: AntCaste) => {
    if (!engine) return;
    const now = Date.now();
    const isDouble = lastCasteClickRef.current.key === caste && now - lastCasteClickRef.current.time < 380;
    lastCasteClickRef.current = { key: caste, time: now };
    engine.selectAllOfCaste(caste, isShiftQueueActive);
    if (isDouble) {
      engine.centerOnCaste(caste);
    }
  };

  const handleSelectArmyButton = () => {
    if (!engine) return;
    const now = Date.now();
    const isDouble = lastCasteClickRef.current.key === 'army' && now - lastCasteClickRef.current.time < 380;
    lastCasteClickRef.current = { key: 'army', time: now };
    engine.selectAllArmy();
    if (isDouble) {
      engine.centerOnArmy();
    }
  };

  const handleSelectQueenButton = () => {
    if (!engine) return;
    engine.selectQueen(true);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(Math.max(0, seconds) / 60);
    const secs = Math.floor(Math.max(0, seconds) % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Live colony caste counts for player team
  const playerAnts = (engine?.ants || []).filter(
    (a) => a.hp > 0 && (gameMode === 'waves' || !a.team || a.team === playerTeam)
  );
  const workerCount = playerAnts.filter((a) => a.caste === 'worker').length;
  const soldierCount = playerAnts.filter((a) => a.caste === 'soldier').length;
  const spitterCount = playerAnts.filter((a) => a.caste === 'spitter').length;
  const titanCount = playerAnts.filter((a) => a.caste === 'titan').length;
  const armyCount = soldierCount + spitterCount + titanCount;

  const queenHpPct = Math.max(0, Math.min(100, (queenHp / Math.max(1, maxQueenHp)) * 100));
  const queenEnergyPct = Math.max(0, Math.min(100, (queenEnergy / Math.max(1, maxQueenEnergy)) * 100));
  const canQueenBreak = queenEnergy >= 20;

  const selectedQueen = selectedAnts.find((a) => a.caste === 'queen');
  const selectedCasteCounts = selectedAnts.reduce<Partial<Record<AntCaste, number>>>((acc, ant) => {
    acc[ant.caste] = (acc[ant.caste] || 0) + 1;
    return acc;
  }, {});
  const selectedCastesList = Object.entries(selectedCasteCounts) as Array<[AntCaste, number]>;
  const isSingleCasteSelected = (caste: AntCaste) =>
    selectedAnts.length > 0 && selectedAnts.every((a) => a.caste === caste);

  const activeBuildConfig = engine?.buildMode ? BUILDING_CONFIGS[engine.buildMode] : null;
  const stealthCost = getStealthUpgradeCost(stealthHarvesterCount);
  const passiveCost = getPassiveUpgradeCost(passiveHarvesterCount);

  const renderBuildingInspector = (b: BuildingEntity) => {
    const hpPct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
    const purchased = b.purchasedUnitCount || 0;
    const nextAntCost = getBuildingAntUpgradeCost(purchased);
    const unitTotal = purchased + 1;

    return (
      <div className="flex flex-col gap-2 h-full justify-between">
        {/* Top Row: Name, HP & Destroy */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-amber-200 tracking-wide truncate">{b.name}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1b130e] border border-amber-900/50 text-stone-300 tabular-nums shrink-0">
              {b.tileWidth}x{b.tileHeight}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <div className="w-20 h-1.5 bg-stone-900 rounded-full overflow-hidden border border-stone-700/60">
                <div
                  className={`h-full transition-all ${hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-stone-300 tabular-nums">
                {Math.ceil(b.hp)}/{b.maxHp}
              </span>
            </div>
            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.destroyBuilding(b))}
              className="p-1 rounded bg-rose-950/50 hover:bg-rose-900/70 border border-rose-800/60 text-rose-300 cursor-pointer transition-colors"
              title="Détruire ce bâtiment"
              aria-label="Détruire ce bâtiment"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Context Actions & Upgrades */}
        <div className="flex flex-wrap items-center gap-1.5">
          {b.type === 'harvester' && (() => {
            const batchSiphon = engine?.getBatchSiphonSummary() ?? { count: 0, totalCost: 0 };
            const unspecializedNestsCount = batchSiphon.count;
            const batchSiphonCost = batchSiphon.totalCost;
            return (
              <>
                {b.specialization !== 'passive_siphon' && (
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => engine?.selectBuildingUnits(b.id))}
                    className="px-2 py-1 rounded bg-[#1c1510] hover:bg-emerald-950/70 border border-emerald-700/60 text-emerald-200 text-[11px] font-semibold cursor-pointer transition-colors"
                  >
                    Ouvrier
                  </button>
                )}
                {(!b.specialization || b.specialization === 'none') && (
                  <>
                    <button
                      tabIndex={-1}
                      disabled={resources.food < stealthCost}
                      onClick={blurThen(() => engine?.specializeHarvester(b.id, 'stealth_worker'))}
                      className="px-2 py-1 rounded bg-cyan-950/60 hover:bg-cyan-900/70 disabled:opacity-40 border border-cyan-600/70 text-cyan-200 text-[11px] font-semibold cursor-pointer transition-colors tabular-nums"
                      title="Ouvrier souterrain furtif sans collision (choix définitif)"
                    >
                      Furtif · {stealthCost} N
                    </button>
                    <button
                      tabIndex={-1}
                      disabled={resources.food < passiveCost}
                      onClick={blurThen(() => engine?.specializeHarvester(b.id, 'passive_siphon'))}
                      className="px-2 py-1 rounded bg-purple-950/60 hover:bg-purple-900/70 disabled:opacity-40 border border-purple-600/70 text-purple-200 text-[11px] font-semibold cursor-pointer transition-colors tabular-nums"
                      title="Siphon passif (+2 N / 4s, choix définitif)"
                    >
                      Siphon · {passiveCost} N
                    </button>
                  </>
                )}
                {unspecializedNestsCount >= 2 && (
                  <button
                    tabIndex={-1}
                    disabled={resources.food < passiveCost}
                    onClick={blurThen(() => engine?.specializeAllHarvestersToSiphon())}
                    className="px-2 py-1 rounded bg-fuchsia-950/70 hover:bg-fuchsia-900/80 disabled:opacity-40 border border-fuchsia-500/70 text-fuchsia-100 text-[11px] font-semibold cursor-pointer transition-colors tabular-nums"
                    title={`Passer tous les ${unspecializedNestsCount} Forager Nests standards en mode Siphon (total : ${batchSiphonCost} N)`}
                  >
                    Tous en Siphon ({unspecializedNestsCount}) · {batchSiphonCost} N
                  </button>
                )}
                {b.specialization === 'stealth_worker' && (
                  <span className="text-[11px] text-cyan-300 font-mono px-2 py-1 rounded bg-cyan-950/40 border border-cyan-800/50">
                    Furtif souterrain actif
                  </span>
                )}
                {b.specialization === 'passive_siphon' && (
                  <span className="text-[11px] text-purple-300 font-mono px-2 py-1 rounded bg-purple-950/40 border border-purple-800/50">
                    Siphon actif · +2 N/4s
                  </span>
                )}
                <button
                  tabIndex={-1}
                  onClick={blurThen(() => onOpenEvolution('worker'))}
                  className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/70 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Ouvrir les améliorations d'Ouvrières"
                >
                  <Dna className="w-3 h-3 text-amber-300" />
                  <span>Amélior.</span>
                </button>
              </>
            );
          })()}

          {(b.type === 'soldier_chamber' || b.type === 'spitter_den') && (
            <>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.selectBuildingUnits(b.id))}
                className="px-2 py-1 rounded bg-[#1c1510] hover:bg-amber-950/70 border border-amber-700/60 text-amber-200 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Escouade ({unitTotal})
              </button>
              <button
                tabIndex={-1}
                disabled={purchased >= 10 || resources.food < nextAntCost || resources.population >= resources.maxPopulation}
                onClick={blurThen(() => engine?.upgradeBuildingAntCapacity(b.id))}
                className="px-2 py-1 rounded bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-40 border border-rose-600/70 text-rose-100 text-[11px] font-semibold cursor-pointer transition-colors tabular-nums"
                title={resources.population >= resources.maxPopulation ? 'Population maximale atteinte' : undefined}
              >
                {purchased >= 10
                  ? 'Max (11/11)'
                  : `+1 ${b.type === 'soldier_chamber' ? 'Soldat' : 'Cracheuse'} · ${nextAntCost} N (${unitTotal}/11)`}
              </button>
              <button
                tabIndex={-1}
                onClick={blurThen(() => onOpenEvolution(b.type === 'soldier_chamber' ? 'soldier' : 'spitter'))}
                className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/70 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                title={`Ouvrir les améliorations de ${b.type === 'soldier_chamber' ? 'Soldats' : 'Cracheuses'}`}
              >
                <Dna className="w-3 h-3 text-amber-300" />
                <span>Amélior.</span>
              </button>
            </>
          )}

          {b.type === 'titan_chamber' && (
            <>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.selectBuildingUnits(b.id))}
                className="px-2 py-1 rounded bg-[#1c1510] hover:bg-indigo-950/70 border border-indigo-700/60 text-indigo-200 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Titans
              </button>
              {b.isProducingTitan ? (
                <div className="flex-1 min-w-[140px] flex items-center gap-2 px-2 py-1 rounded bg-indigo-950/50 border border-indigo-600/60">
                  <span className="text-[11px] text-indigo-200 font-semibold whitespace-nowrap">
                    Éclosion {isFireQueen ? 'Titan Feu' : 'Titan'}
                  </span>
                  <div className="flex-1 h-2 bg-stone-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-400 transition-all"
                      style={{
                        width: `${Math.min(100, (1 - (b.titanProductionTimer || 0) / (b.titanProductionDuration || 15)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  tabIndex={-1}
                  disabled={resources.food < 200 || resources.population >= resources.maxPopulation}
                  onClick={blurThen(() => engine?.buyTitan(b.id))}
                  className={`px-2.5 py-1 rounded disabled:opacity-40 border text-[11px] font-semibold cursor-pointer transition-colors ${
                    isFireQueen
                      ? 'bg-orange-950/70 hover:bg-orange-900/70 border-orange-500/70 text-orange-100'
                      : 'bg-indigo-950/70 hover:bg-indigo-900/70 border-indigo-500/70 text-indigo-100'
                  }`}
                >
                  Forger {isFireQueen ? 'Titan Cracheur' : 'Titan'} · 200 N
                </button>
              )}
              <button
                tabIndex={-1}
                onClick={blurThen(() => onOpenEvolution('titan'))}
                className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/70 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                title="Ouvrir les améliorations de Titans"
              >
                <Dna className="w-3 h-3 text-amber-300" />
                <span>Amélior.</span>
              </button>
            </>
          )}

          {b.type === 'defense_nest' && (
            <>
              <button
                tabIndex={-1}
                disabled={upgrades.defenseSlowUpgrade || resources.food < 70}
                onClick={blurThen(() => engine?.purchaseUpgrade('defenseSlowUpgrade'))}
                className="px-2.5 py-1 rounded bg-purple-950/60 hover:bg-purple-900/70 disabled:opacity-40 border border-purple-600/70 text-purple-100 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                {upgrades.defenseSlowUpgrade ? 'Bave ralentissante active' : 'Bave ralentissante · 70 N'}
              </button>
              <button
                tabIndex={-1}
                onClick={blurThen(() => onOpenEvolution('defense'))}
                className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/70 text-amber-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Dna className="w-3 h-3 text-amber-300" />
                <span>Amélior.</span>
              </button>
            </>
          )}

          {b.type === 'turret' && (
            <>
              {(
                [
                  { id: 'turretDamageLevel' as const, label: 'DGT' },
                  { id: 'turretRangeLevel' as const, label: 'Portée' },
                  { id: 'turretRegenLevel' as const, label: 'Régén.' },
                  { id: 'turretHpLevel' as const, label: 'PV' },
                ] as const
              ).map((item) => {
                const cfg = UPGRADE_CONFIGS.find((u) => u.id === item.id);
                if (!cfg) return null;
                const lvl = (upgrades[item.id] as number) || 0;
                const isMax = lvl >= cfg.maxLevel;
                const cost = getUpgradeCost(cfg, lvl).food;
                return (
                  <button
                    key={item.id}
                    tabIndex={-1}
                    disabled={isMax || resources.food < cost}
                    onClick={blurThen(() => engine?.purchaseUpgrade(item.id))}
                    className="px-2 py-1 rounded bg-sky-950/60 hover:bg-sky-900/70 disabled:opacity-40 border border-sky-600/70 text-sky-100 text-[10px] font-mono font-semibold cursor-pointer transition-colors tabular-nums"
                    title={`${cfg.name} (${lvl}/${cfg.maxLevel})`}
                  >
                    {item.label} {lvl}/{cfg.maxLevel} {isMax ? 'MAX' : `· ${cost}N`}
                  </button>
                );
              })}
            </>
          )}

          {b.type === 'mucus_spreader' && (
            <span
              className={`text-[11px] font-mono px-2.5 py-1 rounded border ${
                b.isActive === false
                  ? 'text-amber-300 bg-amber-950/50 border-amber-700/60'
                  : 'text-fuchsia-300 bg-fuchsia-950/40 border-fuchsia-800/50'
              }`}
            >
              {b.isActive === false
                ? 'En pause (Nourr. < 2) · Rayon 3,5 blocs'
                : 'Mucus actif · Rayon 3,5 blocs · 2 N/4s'}
            </span>
          )}
        </div>

        {/* Bottom quick focus bar */}
        <div className="flex items-center justify-between pt-1 border-t border-amber-950/60 text-[10px] text-stone-400">
          <span>Bâtiment actif · Cliquez ailleurs pour désélectionner</span>
          <button
            tabIndex={-1}
            onClick={blurThen(() => engine?.centerOn(b.worldX, b.worldY))}
            className="px-2 py-0.5 rounded bg-[#1b130e] hover:bg-amber-950/70 border border-amber-800/50 text-amber-200 font-semibold cursor-pointer flex items-center gap-1"
          >
            <Focus className="w-3 h-3" /> Centrer [R]
          </button>
        </div>
      </div>
    );
  };

  const renderUnitInspector = () => {
    if (selectedAnts.length === 0) {
      return (
        <div className="flex flex-col justify-between h-full">
          <div className="flex items-center justify-between text-xs text-stone-300">
            <span className="font-semibold text-amber-200/90">Aucune unité sélectionnée</span>
            <span className="text-[10px] font-mono text-stone-400">
              {playerAnts.length} fourmis actives
            </span>
          </div>
          <p className="text-[11px] text-stone-400 leading-relaxed">
            Cliquez sur une fourmi, tracez un cadre ou utilisez <span className="text-amber-300 font-mono">[1-4]</span> pour commander chaque caste. Glissez au <span className="text-stone-200">Clic Droit</span> pour déplacer la caméra.
          </p>
          <div className="flex items-center justify-between pt-1.5 border-t border-amber-950/60">
            <div className="flex items-center gap-1.5">
              <button
                tabIndex={-1}
                onClick={blurThen(handleToggleShift)}
                className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  isShiftQueueActive
                    ? 'bg-cyan-950/80 border-cyan-400 text-cyan-200'
                    : 'bg-[#19120d] hover:bg-[#241a13] border-stone-700/70 text-stone-300'
                }`}
                title="Enchaîner plusieurs ordres [Maj]"
              >
                <ListOrdered className="w-3 h-3" />
                <span>File [Maj]</span>
              </button>
              <button
                tabIndex={-1}
                onClick={blurThen(() => onToggleControlsHelp?.())}
                className="px-2 py-1 rounded bg-[#19120d] hover:bg-[#241a13] border border-stone-700/70 text-stone-300 text-[10px] font-mono flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Keyboard className="w-3 h-3 text-amber-400" />
                <span>Commandes [?]</span>
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.zoomOut())}
                className="p-1 rounded bg-[#19120d] hover:bg-[#261c14] border border-stone-700/70 text-stone-300 cursor-pointer"
                title="Dézoomer"
                aria-label="Dézoomer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.zoomIn())}
                className="p-1 rounded bg-[#19120d] hover:bg-[#261c14] border border-stone-700/70 text-stone-300 cursor-pointer"
                title="Zoomer"
                aria-label="Zoomer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    const single = selectedAnts.length === 1 ? selectedAnts[0] : null;
    const singleMeta = single ? CASTE_META[single.caste] : null;
    const singleName =
      single && singleMeta
        ? isFireQueen && singleMeta.fireLabel
          ? singleMeta.fireLabel
          : single.isCloaked
            ? `${singleMeta.label} Furtive`
            : singleMeta.label
        : '';

    const queuedCount = selectedAnts.reduce((sum, a) => sum + (a.orderQueue?.length || 0), 0);

    return (
      <div className="flex flex-col justify-between h-full gap-1.5">
        {single ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold tracking-wide ${singleMeta?.color || 'text-amber-200'}`}>
                  {singleName}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1b130e] border border-stone-700/60 text-stone-300 uppercase">
                  {single.commandMode === 'hold'
                    ? 'TENIR'
                    : single.commandMode === 'patrol'
                      ? 'PATROUILLE'
                      : single.commandMode === 'attack_move'
                        ? 'ATT.-MOUV.'
                        : single.commandMode === 'move'
                          ? 'DÉGAGER'
                          : single.commandMode === 'build'
                            ? 'BÂTIR'
                            : single.state}
                </span>
                {queuedCount > 0 && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-600/60 text-cyan-300 tabular-nums">
                    +{queuedCount} file
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-stone-400 tabular-nums">
                <span>DGT <strong className="text-stone-200">{Math.round(single.damage)}</strong></span>
                <span>VIT <strong className="text-stone-200">{Math.round(single.speed)}</strong></span>
                <span>PORTÉE <strong className="text-stone-200">{Math.round(single.range)}</strong></span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono text-emerald-300 tabular-nums">
                  {Math.ceil(single.hp)}/{single.maxHp} PV
                </span>
              </div>
              <div className="w-24 h-1.5 bg-stone-900 rounded-full overflow-hidden border border-stone-700/60">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (single.hp / Math.max(1, single.maxHp)) * 100))}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-amber-200 tabular-nums">
                Escouade · {selectedAnts.length} unités
              </span>
              {queuedCount > 0 && (
                <span className="text-[10px] font-mono text-cyan-300 tabular-nums">
                  {queuedCount} ordres en file
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {selectedCastesList.map(([caste, count]) => {
                const meta = CASTE_META[caste];
                const label = isFireQueen && meta.fireLabel ? meta.fireLabel : meta.label;
                return (
                  <button
                    key={caste}
                    tabIndex={-1}
                    onClick={blurThen(() => engine?.selectAllOfCaste(caste, false))}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold cursor-pointer transition-colors bg-[#1a120d] hover:bg-[#271b13] ${meta.border} ${meta.color} tabular-nums`}
                    title={`Isoler uniquement les ${label}s`}
                  >
                    {label} ×{count}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* StarCraft II Direct Tactical Order Bar */}
        <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t border-amber-950/60">
          <div className="flex items-center flex-wrap gap-1">
            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.setCommandCursor(commandCursor === 'attack_move' ? null : 'attack_move'))}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                commandCursor === 'attack_move'
                  ? 'bg-rose-900/90 border-rose-400 text-rose-100'
                  : 'bg-[#1b130e] hover:bg-rose-950/70 border-rose-800/60 text-rose-200'
              }`}
              title="Attaque-Mouvement : avance et engage tout ennemi en route [Q / A sur AZERTY]"
            >
              <Crosshair className="w-3 h-3 text-rose-400" />
              <span>Att.-Mouv.</span>
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[Q]</kbd>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.setCommandCursor(commandCursor === 'move' ? null : 'move'))}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                commandCursor === 'move'
                  ? 'bg-emerald-900/90 border-emerald-400 text-emerald-100'
                  : 'bg-[#1b130e] hover:bg-emerald-950/70 border-emerald-800/60 text-emerald-200'
              }`}
              title="Déplacement strict / Dégager du combat immédiatement sans re-cibler [M ou Clic Droit]"
            >
              <Navigation className="w-3 h-3 text-emerald-400" />
              <span>Dégager</span>
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[M]</kbd>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.holdPositionSelectedUnits())}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                selectedAnts.some((a) => a.commandMode === 'hold')
                  ? 'bg-amber-900/90 border-amber-400 text-amber-100'
                  : 'bg-[#1b130e] hover:bg-amber-950/70 border-amber-800/60 text-amber-200'
              }`}
              title="Tenir la position : attaque à portée sans jamais poursuivre [H]"
            >
              <Shield className="w-3 h-3 text-amber-400" />
              <span>Tenir</span>
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[H]</kbd>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.setCommandCursor(commandCursor === 'patrol' ? null : 'patrol'))}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                commandCursor === 'patrol'
                  ? 'bg-sky-900/90 border-sky-400 text-sky-100'
                  : 'bg-[#1b130e] hover:bg-sky-950/70 border-sky-800/60 text-sky-200'
              }`}
              title="Patrouille aller-retour avec engagement automatique [P]"
            >
              <Repeat className="w-3 h-3 text-sky-400" />
              <span>Patr.</span>
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[P]</kbd>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.stopSelectedUnits())}
              className="px-2 py-1 rounded bg-[#1b130e] hover:bg-stone-800/80 border border-stone-700/70 text-stone-200 text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              title="Stopper les unités et vider leur file d'ordres [X]"
            >
              <OctagonX className="w-3 h-3 text-stone-400" />
              <span>Halte</span>
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[X]</kbd>
            </button>

            {selectedQueen && (
              <button
                tabIndex={-1}
                disabled={!canQueenBreak}
                onClick={blurThen(() => engine?.queenInstantBreakTarget())}
                className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-40 ${
                  canQueenBreak
                    ? isFireQueen
                      ? 'bg-orange-950/80 hover:bg-orange-900/80 border-orange-500/80 text-orange-100'
                      : 'bg-amber-950/80 hover:bg-amber-900/80 border-amber-500/80 text-amber-100'
                    : 'bg-[#1b130e] border-stone-700 text-stone-400'
                }`}
                title="Briser instantanément le mur le plus proche (20 ÉN) [E]"
              >
                <Pickaxe className="w-3 h-3" />
                <span>Briser Mur</span>
                <kbd className="hidden lg:inline text-[9px] opacity-80">[E]</kbd>
              </button>
            )}

            <button
              tabIndex={-1}
              onClick={blurThen(handleToggleShift)}
              className={`px-2 py-1 rounded border text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                isShiftQueueActive
                  ? 'bg-cyan-950/80 border-cyan-400 text-cyan-200'
                  : 'bg-[#1b130e] hover:bg-[#251b14] border-stone-700/70 text-stone-300'
              }`}
              title="Activer/désactiver la file d'ordres [Maj]"
            >
              <ListOrdered className="w-3 h-3" />
              <span>File</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => {
                const primaryCaste = selectedAnts[0]?.caste;
                const tab: UpgradeCategory | 'all' =
                  primaryCaste === 'worker' ||
                  primaryCaste === 'soldier' ||
                  primaryCaste === 'spitter' ||
                  primaryCaste === 'titan' ||
                  primaryCaste === 'queen'
                    ? primaryCaste
                    : 'all';
                onOpenEvolution(tab);
              })}
              className="px-2 py-1 rounded bg-amber-950/75 hover:bg-amber-900/85 border border-amber-500/70 text-amber-100 text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              title="Améliorations génétiques de cette unité [T]"
            >
              <Dna className="w-3 h-3 text-amber-300" />
              <span>Amélior.</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.centerOnSelection())}
              className="px-2 py-1 rounded bg-[#1b130e] hover:bg-amber-950/60 border border-stone-700/70 text-stone-200 text-[10px] font-mono font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              title="Centrer la caméra sur la sélection [R]"
            >
              <Focus className="w-3 h-3 text-amber-400" />
              <kbd className="hidden lg:inline text-[9px] text-stone-400">[R]</kbd>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.zoomOut())}
              className="p-1 rounded bg-[#19120d] hover:bg-[#261c14] border border-stone-700/70 text-stone-300 cursor-pointer"
              title="Dézoomer"
              aria-label="Dézoomer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(() => engine?.zoomIn())}
              className="p-1 rounded bg-[#19120d] hover:bg-[#261c14] border border-stone-700/70 text-stone-300 cursor-pointer"
              title="Zoomer"
              aria-label="Zoomer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const affordableUpgradesCount = UPGRADE_CONFIGS.filter((u) => {
    const lvl =
      typeof upgrades[u.id] === 'boolean' ? (upgrades[u.id] ? 1 : 0) : (upgrades[u.id] as number) || 0;
    if (lvl >= u.maxLevel) return false;
    return resources.food >= getUpgradeCost(u, lvl).food;
  }).length;

  const buildItemsEconomy = [
    {
      type: 'harvester' as const,
      name: 'Forager Nest',
      key: 'B',
      cost: BUILDING_CONFIGS.harvester.costFood,
      meta: '1x1 · Ouvrier',
      accent: 'text-emerald-300',
      activeBorder: 'border-emerald-400 bg-emerald-950/50',
    },
    {
      type: 'mucus_spreader' as const,
      name: 'Diffuseur',
      key: 'J',
      cost: BUILDING_CONFIGS.mucus_spreader.costFood,
      meta: '1x1 · Mucus +3',
      accent: 'text-fuchsia-300',
      activeBorder: 'border-fuchsia-400 bg-fuchsia-950/50',
    },
    {
      type: 'defense_nest' as const,
      name: 'Nid Défensif',
      key: 'N',
      cost: BUILDING_CONFIGS.defense_nest.costFood,
      meta: '1x1 · Gardes',
      accent: 'text-purple-300',
      activeBorder: 'border-purple-400 bg-purple-950/50',
    },
    {
      type: 'turret' as const,
      name: 'Tourelle',
      key: 'U',
      cost: BUILDING_CONFIGS.turret.costFood,
      meta: '1x1 · Épines',
      accent: 'text-sky-300',
      activeBorder: 'border-sky-400 bg-sky-950/50',
    },
  ];

  const buildItemsMilitary = [
    {
      type: 'soldier_chamber' as const,
      name: 'Caserne',
      key: 'C',
      cost: BUILDING_CONFIGS.soldier_chamber.costFood,
      meta: '1x1 · Soldat',
      accent: 'text-rose-300',
      activeBorder: 'border-rose-400 bg-rose-950/50',
    },
    {
      type: 'spitter_den' as const,
      name: 'Repaire',
      key: 'V',
      cost: BUILDING_CONFIGS.spitter_den.costFood,
      meta: '2x1 · Cracheuse',
      accent: 'text-lime-300',
      activeBorder: 'border-lime-400 bg-lime-950/50',
    },
    {
      type: 'titan_chamber' as const,
      name: 'Ch. Titans',
      key: 'G',
      cost: BUILDING_CONFIGS.titan_chamber.costFood,
      meta: isFireQueen ? '2x2 · Titan Feu' : '2x2 · Titan',
      accent: isFireQueen ? 'text-orange-300' : 'text-indigo-300',
      activeBorder: isFireQueen ? 'border-orange-400 bg-orange-950/50' : 'border-indigo-400 bg-indigo-950/50',
    },
  ];

  const toggleBuild = (type: typeof buildItemsEconomy[number]['type'] | typeof buildItemsMilitary[number]['type']) => {
    if (!engine) return;
    engine.setBuildMode(engine.buildMode === type ? null : type);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none">
      {/* =================================================================== */}
      {/* 1. TOP PERIMETER BAR — DESKTOP (>= 1024px)                           */}
      {/* =================================================================== */}
      <header className="hidden lg:flex items-center justify-between gap-3 px-3 pt-2.5 safe-top safe-left safe-right">
        {/* Left: Queen Vitality & Energy Plaque */}
        <button
          tabIndex={-1}
          onClick={blurThen(handleSelectQueenButton)}
          className={`pointer-events-auto flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0e0a08]/94 border shadow-[0_8px_28px_rgba(0,0,0,0.65)] cursor-pointer transition-colors whitespace-nowrap ${
            isFireQueen
              ? 'border-orange-600/60 hover:border-orange-400/80'
              : 'border-amber-700/55 hover:border-amber-500/80'
          }`}
          title="Sélectionner et centrer la Reine [F1 / Espace]"
        >
          <div className="flex items-center gap-1.5">
            {isFireQueen ? (
              <Flame className="w-4 h-4 text-orange-400 shrink-0" />
            ) : (
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span
              className={`text-xs font-bold tracking-wider uppercase ${
                isFireQueen ? 'text-orange-200' : 'text-amber-200'
              }`}
            >
              {isFireQueen ? 'Reine de Feu' : 'Reine'}
            </span>
          </div>

          <div className="h-5 w-px bg-amber-950/90" />

          {/* HP bar */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-stone-400">PV</span>
            <div className="w-20 h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-700/60">
              <div
                className={`h-full transition-all duration-150 ${
                  isFireQueen
                    ? 'bg-gradient-to-r from-orange-500 to-amber-400'
                    : queenHpPct > 35
                      ? 'bg-gradient-to-r from-emerald-500 to-lime-400'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${queenHpPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono font-semibold text-stone-100 tabular-nums">
              {Math.ceil(queenHp)}/{maxQueenHp}
            </span>
          </div>

          {/* Energy bar */}
          <div className="flex items-center gap-1.5">
            <Zap className={`w-3 h-3 shrink-0 ${canQueenBreak ? 'text-cyan-400' : 'text-stone-500'}`} />
            <div className="w-16 h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-700/60">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-sky-300 transition-all duration-150"
                style={{ width: `${queenEnergyPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono font-semibold text-cyan-200 tabular-nums">
              {Math.floor(queenEnergy)}/{maxQueenEnergy}
            </span>
          </div>
        </button>

        {/* Center: Economy & Match Objective Strip */}
        <div className="pointer-events-auto flex items-center gap-3.5 px-4 py-1.5 rounded-lg bg-[#0e0a08]/94 border border-amber-800/50 shadow-[0_8px_28px_rgba(0,0,0,0.65)] whitespace-nowrap">
          {/* Food hero counter */}
          <div className="flex items-center gap-1.5" title="Nourriture de la colonie">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400/90">Nourr.</span>
            <span className="text-sm font-mono font-bold text-emerald-300 tabular-nums">
              {Math.floor(resources.food)} N
            </span>
          </div>

          <div className="h-4 w-px bg-amber-950/90" />

          {/* Population */}
          <div className="flex items-center gap-1.5" title="Population de fourmis">
            <Bug className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="text-xs font-mono font-bold text-amber-200 tabular-nums">
              {resources.population} / {resources.maxPopulation}
            </span>
          </div>

          <div className="h-4 w-px bg-amber-950/90" />

          {/* Mode Readout */}
          {gameMode === 'waves' && (
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="text-stone-300 font-semibold">
                VAGUE {wave.waveNumber}/{wave.totalWaves}
              </span>
              {wave.isWaveActive ? (
                <span className="px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 text-rose-200 text-[11px] font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-rose-400" />
                  {wave.enemyCount} ennemis
                </span>
              ) : (
                <span
                  className={`text-xs font-bold ${
                    wave.incomingWarning ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {formatTime(wave.timeRemaining)}
                </span>
              )}
            </div>
          )}

          {gameMode === 'pvp' && (
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {pvpQueens.map((q) => {
                const tc = TEAM_COLORS[q.team] || TEAM_COLORS.red;
                return (
                  <span
                    key={q.team}
                    className={`flex items-center gap-1 tabular-nums ${
                      q.isAlive ? tc.text : 'text-stone-600 line-through'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${q.isAlive ? tc.bg : 'bg-stone-600'}`} />
                    {Math.ceil(q.hp)}
                  </span>
                );
              })}
            </div>
          )}

          {gameMode === 'ctf' && (
            <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
              <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              {Object.entries(ctfScores).map(([team, score]) => {
                const tc = TEAM_COLORS[team] || TEAM_COLORS.red;
                return (
                  <span key={team} className={`${tc.text} font-bold`}>
                    {tc.label[0]}:{Math.floor(score)}s
                  </span>
                );
              })}
              {flagCarrierTeam && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/60 text-amber-200">
                  Porteur : {TEAM_COLORS[flagCarrierTeam]?.label || flagCarrierTeam}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            tabIndex={-1}
            onClick={blurThen(() => onOpenEvolution())}
            className="px-2.5 py-1.5 rounded-lg bg-amber-950/92 hover:bg-amber-900/95 border border-amber-500/80 text-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-[0_6px_20px_rgba(0,0,0,0.5)] whitespace-nowrap"
            title="Ouvrir la Chambre d'Évolution & Améliorations [T]"
          >
            <Dna className="w-3.5 h-3.5 text-amber-300" />
            <span>Améliorations</span>
            {affordableUpgradesCount > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-amber-500 text-stone-950 text-[10px] font-mono font-black tabular-nums">
                {affordableUpgradesCount}
              </span>
            )}
            <kbd className="text-[10px] font-mono text-amber-300/90">[T]</kbd>
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(toggleCameraAngle)}
            className={`px-2 py-1.5 rounded-lg border text-[11px] font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow whitespace-nowrap ${
              cameraPreset === 'cinematic'
                ? 'bg-sky-950/92 hover:bg-sky-900/95 border-sky-400/80 text-sky-100'
                : 'bg-[#0e0a08]/94 hover:bg-[#1a130e] border-amber-700/60 text-amber-200'
            }`}
            title="Basculer l'angle de la caméra 3D (Tactique 62° / Cinématique 40°)"
            aria-label="Angle caméra 3D"
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span>{cameraPreset === 'cinematic' ? '3D Cinéma' : '3D Tactique'}</span>
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(toggleFog)}
            className={`p-2 rounded-lg border cursor-pointer transition-colors shadow ${
              isFogActive
                ? 'bg-[#0e0a08]/94 hover:bg-[#1a130e] border-emerald-700/60 text-emerald-300'
                : 'bg-[#0e0a08]/94 hover:bg-[#1a130e] border-stone-700/70 text-stone-500'
            }`}
            title={isFogActive ? 'Brouillard de guerre : Actif' : 'Brouillard de guerre : Désactivé'}
            aria-label="Brouillard de guerre"
          >
            {isFogActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(() => onToggleControlsHelp?.())}
            className={`p-2 rounded-lg border cursor-pointer transition-colors shadow ${
              showControlsHelp
                ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                : 'bg-[#0e0a08]/94 hover:bg-[#1a130e] border-amber-900/50 text-stone-300 hover:text-amber-200'
            }`}
            title="Afficher les raccourcis clavier [? / F9]"
            aria-label="Raccourcis clavier"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(toggleFullscreen)}
            className="p-2 rounded-lg bg-[#0e0a08]/94 hover:bg-[#1a130e] border border-amber-900/50 text-stone-300 hover:text-amber-200 cursor-pointer transition-colors shadow"
            title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            aria-label="Plein écran"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(onToggleMute)}
            className="p-2 rounded-lg bg-[#0e0a08]/94 hover:bg-[#1a130e] border border-amber-900/50 text-stone-300 hover:text-amber-200 cursor-pointer transition-colors shadow"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label="Son"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(onPause)}
            className="p-2 rounded-lg bg-[#0e0a08]/94 hover:bg-[#1a130e] border border-amber-900/50 text-stone-300 hover:text-amber-200 cursor-pointer transition-colors shadow"
            title="Pause [Échap / F10]"
            aria-label="Pause"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* =================================================================== */}
      {/* 2. TOP BAR — MOBILE & TABLET (< 1024px)                              */}
      {/* =================================================================== */}
      <header className="flex lg:hidden items-center justify-between gap-1 safe-top safe-left safe-right">
        <button
          tabIndex={-1}
          onClick={blurThen(handleSelectQueenButton)}
          className="pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#0e0a08]/94 border border-amber-800/60 text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0"
        >
          {isFireQueen ? (
            <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          ) : (
            <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span className="text-emerald-300 font-bold">{Math.floor(resources.food)}N</span>
          <span className="text-stone-600">·</span>
          <span className="text-amber-200">
            {resources.population}/{resources.maxPopulation}
          </span>
          <span className="text-stone-600">·</span>
          <span className="text-cyan-300">{Math.floor(queenEnergy)}ÉN</span>
        </button>

        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          {gameMode === 'waves' && (
            <span className="px-1.5 py-1.5 rounded-lg bg-[#0e0a08]/94 border border-amber-900/50 text-[10px] font-mono text-amber-200 tabular-nums whitespace-nowrap">
              V{wave.waveNumber} {wave.isWaveActive ? `${wave.enemyCount}!` : formatTime(wave.timeRemaining)}
            </span>
          )}
          <button
            tabIndex={-1}
            onClick={blurThen(() => onOpenEvolution())}
            className="px-2 py-1.5 rounded-lg bg-amber-950/92 border border-amber-500/80 text-amber-100 text-[10px] font-mono font-bold flex items-center gap-1 whitespace-nowrap"
            aria-label="Améliorations"
          >
            <Dna className="w-3.5 h-3.5 text-amber-300" />
            <span>Amél.</span>
            {affordableUpgradesCount > 0 && (
              <span className="px-1 rounded bg-amber-500 text-stone-950 text-[9px] font-black tabular-nums">
                {affordableUpgradesCount}
              </span>
            )}
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(toggleFog)}
            className={`p-1.5 rounded-lg border ${
              isFogActive
                ? 'bg-[#0e0a08]/94 border-emerald-700/60 text-emerald-300'
                : 'bg-[#0e0a08]/94 border-stone-700 text-stone-500'
            }`}
            aria-label="Brouillard de guerre"
          >
            {isFogActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(onPause)}
            className="p-1.5 rounded-lg bg-[#0e0a08]/94 border border-amber-900/60 text-stone-200"
            aria-label="Pause"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* =================================================================== */}
      {/* 3. CONTEXTUAL BUILD / COMMAND CURSOR / QUEEN BUILD QUEUE BANNER      */}
      {/* =================================================================== */}
      {(activeBuildConfig || commandCursor || pendingBuildsCount > 0) && (
        <div
          className="pointer-events-none fixed left-1/2 -translate-x-1/2 z-30 px-3 max-w-[96vw] flex flex-col items-center gap-1.5"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.5rem)' }}
        >
          {activeBuildConfig && (
            <div className="pointer-events-auto flex items-center gap-3 px-3.5 py-1.5 rounded-lg bg-[#16100b]/95 border border-amber-500/80 shadow-[0_10px_28px_rgba(0,0,0,0.75)] text-xs whitespace-nowrap">
              <Hammer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-bold text-amber-200">{activeBuildConfig.name}</span>
              <span className="hidden md:inline text-[11px] text-stone-300 font-mono">
                La Reine se déplacera pour bâtir · Maj + Clic : enchaîner · Clic D / Échap : annuler
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.cancelBuildMode())}
                className="px-2 py-0.5 rounded bg-rose-950/80 hover:bg-rose-900 border border-rose-600/70 text-rose-200 text-[11px] font-semibold cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}

          {!activeBuildConfig && commandCursor && (
            <div
              className={`pointer-events-auto flex items-center gap-3 px-3.5 py-1.5 rounded-lg bg-[#16100b]/95 border shadow-[0_10px_28px_rgba(0,0,0,0.75)] text-xs whitespace-nowrap ${
                commandCursor === 'attack_move'
                  ? 'border-rose-500/80'
                  : commandCursor === 'patrol'
                    ? 'border-sky-500/80'
                    : 'border-emerald-500/80'
              }`}
            >
              {commandCursor === 'attack_move' && <Crosshair className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
              {commandCursor === 'patrol' && <Repeat className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
              {commandCursor === 'move' && <Navigation className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              <span
                className={`font-bold ${
                  commandCursor === 'attack_move'
                    ? 'text-rose-200'
                    : commandCursor === 'patrol'
                      ? 'text-sky-200'
                      : 'text-emerald-200'
                }`}
              >
                {commandCursor === 'attack_move'
                  ? 'Attaque-Mouvement [Q]'
                  : commandCursor === 'patrol'
                    ? 'Patrouille [P]'
                    : 'Dégager / Mouvement [M]'}
              </span>
              <span className="hidden md:inline text-[11px] text-stone-300 font-mono">
                {commandCursor === 'attack_move'
                  ? 'Clic Gauche : attaquer en avançant · Clic D / Échap : annuler'
                  : commandCursor === 'patrol'
                    ? 'Clic Gauche : point de ronde · Clic D / Échap : annuler'
                    : 'Clic Gauche : dégager du combat sans riposter · Clic D / Échap : annuler'}
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.setCommandCursor(null))}
                className="px-2 py-0.5 rounded bg-stone-900 hover:bg-stone-800 border border-stone-600/70 text-stone-200 text-[11px] font-semibold cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}

          {pendingBuildsCount > 0 && (
            <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1 rounded-lg bg-[#140f0a]/92 border border-amber-600/70 shadow text-[11px] font-mono whitespace-nowrap">
              <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-amber-200 font-semibold">
                Reine en route · {pendingBuildsCount} chantier{pendingBuildsCount > 1 ? 's' : ''}
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.cancelQueenPendingBuilds())}
                className="px-2 py-0.5 rounded bg-rose-950/75 hover:bg-rose-900 border border-rose-600/60 text-rose-200 text-[10px] font-semibold cursor-pointer"
                title="Annuler les chantiers en attente et rembourser 100% de la nourriture"
              >
                Annuler (100% remb.)
              </button>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. CONTROLS & HOTKEYS CHEATSHEET MODAL ([H] or Keyboard button)      */}
      {/* =================================================================== */}
      {showControlsHelp && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
          onClick={() => onToggleControlsHelp?.()}
        >
          <div
            className="w-full max-w-2xl rounded-xl bg-[#110c09] border border-amber-700/70 shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-amber-950/80 bg-[#17100c]">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold tracking-wider uppercase text-amber-200">
                  Commandes & Raccourcis Tactiques
                </h2>
              </div>
              <button
                tabIndex={-1}
                onClick={blurThen(() => onToggleControlsHelp?.())}
                className="p-1 rounded hover:bg-amber-950/70 text-stone-400 hover:text-amber-200 cursor-pointer"
                aria-label="Fermer les raccourcis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 text-xs">
              <div className="space-y-2">
                <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
                  Caméra & Navigation
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Déplacer la caméra</span><kbd className="text-amber-200">ZQSD / Flèches</kbd></li>
                  <li className="flex justify-between gap-2"><span>Glisser la carte</span><kbd className="text-amber-200">Clic Droit / Molette</kbd></li>
                  <li className="flex justify-between gap-2"><span>Zoom tactique</span><kbd className="text-amber-200">Molette</kbd></li>
                  <li className="flex justify-between gap-2"><span>Centrer sur la Reine</span><kbd className="text-amber-200">Espace (x2 sélect.)</kbd></li>
                  <li className="flex justify-between gap-2"><span>Centrer sur sélection</span><kbd className="text-amber-200">R</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  Sélection & Groupes (StarCraft)
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Castes : Ouvr. / Sold. / Crach. / Tit.</span><kbd className="text-emerald-200">1 / 2 / 3 / 4</kbd></li>
                  <li className="flex justify-between gap-2"><span>Créer / Voler groupe de contrôle</span><kbd className="text-amber-200">Ctrl / Alt + 1..5</kbd></li>
                  <li className="flex justify-between gap-2"><span>Rappeler groupe (x2 centrer)</span><kbd className="text-amber-200">1..5</kbd></li>
                  <li className="flex justify-between gap-2"><span>Même caste / Sous-groupe</span><kbd className="text-sky-200">Ctrl+Clic / Tab</kbd></li>
                  <li className="flex justify-between gap-2"><span>Toute l'armée / Reine</span><kbd className="text-amber-200">F ou F2 / F1</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-400">
                  Ordres Tactiques & Dégagement
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Dégager du combat / Déplacer</span><kbd className="text-emerald-200">Clic Droit / M</kbd></li>
                  <li className="flex justify-between gap-2"><span>Attaque-Mouvement (A-Move)</span><kbd className="text-rose-200">Q (A sur AZERTY)</kbd></li>
                  <li className="flex justify-between gap-2"><span>Tenir la position / Patrouille</span><kbd className="text-sky-200">H / P</kbd></li>
                  <li className="flex justify-between gap-2"><span>Enchaîner ordres / Halte</span><kbd className="text-cyan-200">Maj+Clic / X</kbd></li>
                  <li className="flex justify-between gap-2"><span>Reine : Briser un mur</span><kbd className="text-amber-200">E (20 ÉN)</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-mono font-bold uppercase tracking-wider text-sky-400">
                  Construction (Reine) & Système
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Forager Nest / Mucus</span><kbd className="text-emerald-200">B / J</kbd></li>
                  <li className="flex justify-between gap-2"><span>Caserne / Repaire / Titans</span><kbd className="text-rose-200">C / V / G</kbd></li>
                  <li className="flex justify-between gap-2"><span>Nid Défensif / Tourelle</span><kbd className="text-sky-200">N / U</kbd></li>
                  <li className="flex justify-between gap-2"><span>La Reine marche vers le chantier</span><kbd className="text-amber-200">Maj + Clic : file</kbd></li>
                  <li className="flex justify-between gap-2"><span>Évolutions / Pause / Annuler</span><kbd className="text-amber-200">T / F10 / Échap</kbd></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. BOTTOM COMMAND CONSOLE — DESKTOP (>= 1024px)                      */}
      {/* =================================================================== */}
      <footer className="hidden lg:flex items-end justify-between gap-2.5 px-3 pb-2.5 safe-bottom safe-left safe-right">
        {/* Bottom-Left: Upgraded Tactical Minimap */}
        <Minimap
          engine={engine}
          queenHp={queenHp}
          maxQueenHp={maxQueenHp}
          gameMode={gameMode}
          playerTeam={playerTeam}
          pvpQueens={pvpQueens}
        />

        {/* Bottom-Center: Integrated Control Groups + Caste Bar + Selection & Orders Console */}
        <div className="pointer-events-auto flex-1 max-w-[620px] flex flex-col bg-[#0e0a08]/95 border border-amber-800/55 rounded-lg shadow-[0_12px_36px_rgba(0,0,0,0.72)] overflow-hidden">
          {/* StarCraft Control Groups Strip (visible as soon as at least one group Ctrl+1..5 is bound) */}
          {Object.values(controlGroups).some((c) => c > 0) && (
            <div className="flex items-center gap-1 px-2 py-1 bg-[#110c09] border-b border-amber-950/70 font-mono text-[10px]">
              <span className="text-[9px] uppercase tracking-wider text-stone-500 mr-1">Groupes</span>
              {[1, 2, 3, 4, 5].map((slot) => {
                const count = controlGroups[slot] || 0;
                if (count === 0) return null;
                return (
                  <button
                    key={slot}
                    tabIndex={-1}
                    onClick={blurThen(() => engine?.selectControlGroup(slot, false))}
                    className="px-2 py-0.5 rounded bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/60 text-amber-200 font-bold cursor-pointer transition-colors tabular-nums"
                    title={`Groupe ${slot} (${count} unités) · [${slot}] rappeler · Ctrl+${slot} redéfinir`}
                  >
                    G{slot} · {count}
                  </button>
                );
              })}
            </div>
          )}

          {/* Tier 1: Dedicated 1-Button-Per-Unit Caste Bar (flush, zero map overlap!) */}
          <div className="flex items-center gap-1 px-2 py-1.5 bg-[#150f0b] border-b border-amber-950/80 font-mono text-[11px]">
            <button
              tabIndex={-1}
              onClick={blurThen(() => handleSelectCasteButton('worker'))}
              className={`flex-1 px-1.5 py-1 rounded border flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isSingleCasteSelected('worker')
                  ? CASTE_META.worker.activeBg
                  : 'bg-[#1b140f] hover:bg-emerald-950/50 border-stone-800 text-emerald-300'
              }`}
              title="Sélectionner les Ouvrières [1] · Double-clic : centrer"
            >
              <kbd className="text-[9px] text-stone-400">1</kbd>
              <span className="font-semibold">Ouvr.</span>
              <span className="tabular-nums opacity-90">{workerCount}</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => handleSelectCasteButton('soldier'))}
              className={`flex-1 px-1.5 py-1 rounded border flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isSingleCasteSelected('soldier')
                  ? CASTE_META.soldier.activeBg
                  : 'bg-[#1b140f] hover:bg-rose-950/50 border-stone-800 text-rose-300'
              }`}
              title="Sélectionner les Soldats [2] · Double-clic : centrer"
            >
              <kbd className="text-[9px] text-stone-400">2</kbd>
              <span className="font-semibold">Soldats</span>
              <span className="tabular-nums opacity-90">{soldierCount}</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => handleSelectCasteButton('spitter'))}
              className={`flex-1 px-1.5 py-1 rounded border flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isSingleCasteSelected('spitter')
                  ? CASTE_META.spitter.activeBg
                  : 'bg-[#1b140f] hover:bg-lime-950/50 border-stone-800 text-lime-300'
              }`}
              title="Sélectionner les Cracheuses [3] · Double-clic : centrer"
            >
              <kbd className="text-[9px] text-stone-400">3</kbd>
              <span className="font-semibold">Crach.</span>
              <span className="tabular-nums opacity-90">{spitterCount}</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(() => handleSelectCasteButton('titan'))}
              className={`flex-1 px-1.5 py-1 rounded border flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isSingleCasteSelected('titan')
                  ? CASTE_META.titan.activeBg
                  : isFireQueen
                    ? 'bg-[#1b140f] hover:bg-orange-950/50 border-stone-800 text-orange-300'
                    : 'bg-[#1b140f] hover:bg-indigo-950/50 border-stone-800 text-indigo-300'
              }`}
              title={`Sélectionner les ${isFireQueen ? 'Titans Cracheurs' : 'Titans'} [4] · Double-clic : centrer`}
            >
              <kbd className="text-[9px] text-stone-400">4</kbd>
              <span className="font-semibold">{isFireQueen ? 'Tit.Feu' : 'Titans'}</span>
              <span className="tabular-nums opacity-90">{titanCount}</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(handleSelectArmyButton)}
              className="px-2 py-1 rounded border bg-[#1d140f] hover:bg-amber-950/60 border-amber-800/50 text-amber-200 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              title="Sélectionner toute l'armée [F / F2] · Double-clic : centrer"
            >
              <Swords className="w-3 h-3 text-rose-400" />
              <span className="font-semibold">{armyCount}</span>
            </button>

            <button
              tabIndex={-1}
              onClick={blurThen(handleSelectQueenButton)}
              className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isSingleCasteSelected('queen')
                  ? CASTE_META.queen.activeBg
                  : 'bg-[#1d140f] hover:bg-amber-950/70 border-amber-700/60 text-amber-300'
              }`}
              title="Sélectionner et centrer la Reine [F1 / Espace]"
            >
              {isFireQueen ? <Flame className="w-3 h-3 text-orange-400" /> : <Crown className="w-3 h-3 text-amber-400" />}
            </button>
          </div>

          {/* Tier 2: Active Selection & Tactical Orders Panel */}
          <div className="p-2.5 min-h-[126px]">
            {selectedBuilding ? renderBuildingInspector(selectedBuilding) : renderUnitInspector()}
          </div>
        </div>

        {/* Bottom-Right: Compact Collapsible Construction Deck */}
        <div
          className={`pointer-events-auto bg-[#0e0a08]/95 border border-amber-800/55 rounded-lg shadow-[0_12px_36px_rgba(0,0,0,0.72)] transition-[width] duration-200 overflow-hidden ${
            isBuildDeckOpen ? 'w-[388px]' : 'w-[186px]'
          }`}
        >
          {/* Deck Header */}
          <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#150f0b] border-b border-amber-950/80">
            <div className="flex items-center gap-1.5">
              <Hammer className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="text-[11px] font-mono font-bold tracking-wider uppercase text-amber-200">
                Bâtiments
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {isBuildDeckOpen && (
                <button
                  tabIndex={-1}
                  onClick={blurThen(() => onOpenEvolution())}
                  className="px-2 py-0.5 rounded bg-amber-950/85 hover:bg-amber-900 border border-amber-500/70 text-amber-200 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  title="Ouvrir toutes les améliorations génétiques [T]"
                >
                  <Dna className="w-3 h-3 text-amber-300" />
                  <span>Amélior. [T]</span>
                </button>
              )}
              <button
                tabIndex={-1}
                onClick={blurThen(() => setIsBuildDeckOpen((v) => !v))}
                className="p-0.5 rounded hover:bg-amber-950/60 text-stone-400 hover:text-amber-200 cursor-pointer transition-colors"
                title={isBuildDeckOpen ? 'Replier le panneau construction' : 'Ouvrir le panneau construction'}
                aria-label="Afficher ou masquer les bâtiments"
              >
                {isBuildDeckOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {isBuildDeckOpen && (
            <div className="p-2 flex flex-col gap-1.5">
              {/* Row 1: Economy & Defense (2x2 compact cards) */}
              <div className="grid grid-cols-2 gap-1.5 font-mono">
                {buildItemsEconomy.map((item) => {
                  const isActive = engine?.buildMode === item.type;
                  const canAfford = resources.food >= item.cost;
                  return (
                    <button
                      key={item.type}
                      tabIndex={-1}
                      disabled={!canAfford}
                      onClick={blurThen(() => toggleBuild(item.type))}
                      className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                        isActive
                          ? item.activeBorder
                          : 'bg-[#17110d] hover:bg-[#221912] border-stone-800/90 hover:border-amber-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-[11px] font-bold truncate ${item.accent}`}>{item.name}</span>
                        <span className="text-[10px] font-bold text-amber-300 tabular-nums shrink-0">
                          {item.cost} N
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[9px] text-stone-400 mt-0.5">
                        <span className="truncate">{item.meta}</span>
                        <kbd className="px-1 rounded bg-stone-900/90 border border-stone-700/60 text-stone-300">
                          {item.key}
                        </kbd>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Military Barracks (3-col compact cards) */}
              <div className="grid grid-cols-3 gap-1.5 font-mono">
                {buildItemsMilitary.map((item) => {
                  const isActive = engine?.buildMode === item.type;
                  const canAfford = resources.food >= item.cost;
                  return (
                    <button
                      key={item.type}
                      tabIndex={-1}
                      disabled={!canAfford}
                      onClick={blurThen(() => toggleBuild(item.type))}
                      className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                        isActive
                          ? item.activeBorder
                          : 'bg-[#17110d] hover:bg-[#221912] border-stone-800/90 hover:border-amber-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-[11px] font-bold truncate ${item.accent}`}>{item.name}</span>
                        <kbd className="text-[9px] px-1 rounded bg-stone-900/90 border border-stone-700/60 text-stone-300">
                          {item.key}
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between text-[9px] mt-0.5">
                        <span className="text-stone-400 truncate">{item.meta.split(' · ')[1]}</span>
                        <span className="text-amber-300 font-bold tabular-nums">{item.cost} N</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </footer>

      {/* =================================================================== */}
      {/* 6. MOBILE & TOUCH DOCK (< 1024px)                                    */}
      {/* =================================================================== */}
      <footer className="flex lg:hidden flex-col gap-1.5 safe-bottom safe-left safe-right">
        {/* Floating Mobile Minimap when toggled */}
        {showMobileMinimap && (
          <div className="self-start">
            <Minimap
              engine={engine}
              queenHp={queenHp}
              maxQueenHp={maxQueenHp}
              gameMode={gameMode}
              playerTeam={playerTeam}
              pvpQueens={pvpQueens}
              isFloatingMobile
            />
          </div>
        )}

        {/* Touch Mode Quick Bar (>= 44px targets) */}
        <div className="pointer-events-auto flex items-center justify-between gap-1 bg-[#0e0a08]/94 border border-amber-800/55 rounded-lg p-1 font-mono text-[11px]">
          <button
            tabIndex={-1}
            onClick={blurThen(() => handleTouchModeChange('action'))}
            className={`flex-1 min-h-[38px] rounded flex items-center justify-center gap-1 ${
              touchMode === 'action' ? 'bg-amber-600 text-black font-bold' : 'text-stone-300'
            }`}
          >
            <MousePointerClick className="w-3.5 h-3.5" /> Ordre
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(() => handleTouchModeChange('select'))}
            className={`flex-1 min-h-[38px] rounded flex items-center justify-center gap-1 ${
              touchMode === 'select' ? 'bg-sky-600 text-white font-bold' : 'text-stone-300'
            }`}
          >
            <BoxSelect className="w-3.5 h-3.5" /> Cadre
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(() => handleTouchModeChange('pan'))}
            className={`flex-1 min-h-[38px] rounded flex items-center justify-center gap-1 ${
              touchMode === 'pan' ? 'bg-emerald-600 text-white font-bold' : 'text-stone-300'
            }`}
          >
            <Hand className="w-3.5 h-3.5" /> Caméra
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(handleToggleShift)}
            className={`px-2.5 min-h-[38px] rounded flex items-center justify-center ${
              isShiftQueueActive ? 'bg-cyan-700 text-white font-bold' : 'text-stone-300'
            }`}
            aria-label="File d'ordres"
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(() => setShowMobileMinimap((v) => !v))}
            className={`px-2.5 min-h-[38px] rounded flex items-center justify-center ${
              showMobileMinimap ? 'bg-amber-900/80 text-amber-200' : 'text-stone-300'
            }`}
            aria-label="Minicarte"
          >
            <MapIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Collapsible Mobile Tabbed Sheet */}
        <div className="pointer-events-auto bg-[#0e0a08]/95 border border-amber-800/55 rounded-lg overflow-hidden">
          <div className="flex items-center border-b border-amber-950/80 bg-[#150f0b] text-[11px] font-mono">
            {(
              [
                ['build', 'Bâtir'],
                ['units', 'Unités'],
                ['selection', 'Ordre'],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                tabIndex={-1}
                onClick={blurThen(() => {
                  setMobileTab(tab);
                  setIsMobileDockCollapsed(false);
                })}
                className={`flex-1 py-2 font-semibold ${
                  mobileTab === tab && !isMobileDockCollapsed
                    ? 'text-amber-200 border-b-2 border-amber-400 bg-[#1d140e]'
                    : 'text-stone-400'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              tabIndex={-1}
              onClick={blurThen(() => onOpenEvolution())}
              className="flex-1 py-2 font-semibold text-amber-300 flex items-center justify-center gap-1"
            >
              <Dna className="w-3 h-3" /> Amél.
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(() => setIsMobileDockCollapsed((v) => !v))}
              className="px-3 py-2 text-stone-400"
              aria-label="Replier le panneau"
            >
              {isMobileDockCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {!isMobileDockCollapsed && (
            <div className="p-2 max-h-[190px] overflow-y-auto">
              {mobileTab === 'build' && (
                <div className="grid grid-cols-2 gap-1.5 font-mono">
                  {[...buildItemsEconomy, ...buildItemsMilitary].map((item) => (
                    <button
                      key={item.type}
                      tabIndex={-1}
                      disabled={resources.food < item.cost}
                      onClick={blurThen(() => toggleBuild(item.type))}
                      className={`p-2 rounded border text-left disabled:opacity-40 ${
                        engine?.buildMode === item.type
                          ? item.activeBorder
                          : 'bg-[#17110d] border-stone-800'
                      }`}
                    >
                      <div className="flex justify-between text-[11px] font-bold">
                        <span className={item.accent}>{item.name}</span>
                        <span className="text-amber-300 tabular-nums">{item.cost} N</span>
                      </div>
                      <div className="text-[9px] text-stone-400">{item.meta}</div>
                    </button>
                  ))}
                </div>
              )}

              {mobileTab === 'units' && (
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('worker'))}
                    className="p-2 rounded bg-[#17110d] border border-emerald-800/60 text-emerald-300 font-semibold"
                  >
                    Ouvr. ({workerCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('soldier'))}
                    className="p-2 rounded bg-[#17110d] border border-rose-800/60 text-rose-300 font-semibold"
                  >
                    Soldats ({soldierCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('spitter'))}
                    className="p-2 rounded bg-[#17110d] border border-lime-800/60 text-lime-300 font-semibold"
                  >
                    Crach. ({spitterCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('titan'))}
                    className="p-2 rounded bg-[#17110d] border border-indigo-800/60 text-indigo-300 font-semibold"
                  >
                    {isFireQueen ? 'Tit.Feu' : 'Titans'} ({titanCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(handleSelectArmyButton)}
                    className="p-2 rounded bg-[#17110d] border border-amber-700/60 text-amber-200 font-semibold"
                  >
                    Armée ({armyCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(handleSelectQueenButton)}
                    className="p-2 rounded bg-amber-950/60 border border-amber-500/70 text-amber-200 font-semibold"
                  >
                    Reine
                  </button>
                </div>
              )}

              {mobileTab === 'selection' && (
                <div>{selectedBuilding ? renderBuildingInspector(selectedBuilding) : renderUnitInspector()}</div>
              )}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
