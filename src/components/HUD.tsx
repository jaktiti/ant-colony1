/**
 * Ant Colony - StarCraft II Arcade Sim
 * Subterranean Command Console HUD (Desktop + Mobile/Touch)
 * Ergonomic RTS Layout:
 * - Clean Top Perimeter Bar (Queen Plaque, Economy/Wave Strip, Utility Controls — no Evolution button)
 * - Bottom-Left Tactical Minimap (Reine & Armée quick buttons at top)
 * - Bottom-Center 2-Column Inspector (Stats Left + 3-Slot Research Queue Right)
 * - Bottom-Right 5x3 Contextual Forged Command Card Grid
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
  ResearchQueueItem,
} from '../game/types';
import { AntColonyEngine, CONTROL_GROUP_SLOTS } from '../game/engine';
import { getBuildMeta } from '../game/desktopUpdater';
import {
  BUILDING_CONFIGS,
  BASE_NO_DEPOT_FOOD_CAP,
  HARVESTER_LOCAL_FOOD_CAP,
  getHarvesterProductionMultiplier,
  getHarvesterLocalFoodCap,
  DEFENSE_GUARD_MAX_UPGRADE_LEVEL,
  calculateBuildingRegenPerSec,
  calculateDefenseNestMaxGuards,
  calculateTurretStats,
  calculateUnitRegenPerSec,
  getArmorReductionPercent,
  calculateStorageDepotCapacity,
  calculateStorageDepotMaxWorkers,
  calculateStorageDepotWaveUpkeep,
  getStorageDepotEffectiveTier,
  calculateSupportMitigationRatio,
  calculateSupportMaxLinks,
  calculateSupportInternalFoodCap,
} from '../game/rules';
import { Minimap } from './Minimap';
import { CommandCard, CommandSubmenu } from './CommandCard';
import { ResearchQueuePanel } from './ResearchQueuePanel';
import {
  CameraPresetSetting,
  DEFAULT_KEYBINDS,
  KeybindMap,
  formatKeyCode,
} from '../game/settings';
import {
  Volume2,
  VolumeX,
  Pause,
  Zap,
  Crown,
  Flame,
  Hammer,
  AlertTriangle,
  Crosshair,
  Hand,
  BoxSelect,
  MousePointerClick,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  Flag,
  Maximize,
  Minimize,
  Eye,
  EyeOff,
  ListOrdered,
  Keyboard,
  X,
  Bug,
  Navigation,
  Pickaxe,
  Repeat,
  Video,
  ShieldAlert,
  Link2,
} from 'lucide-react';

export type { CommandSubmenu };

interface HUDProps {
  engine: AntColonyEngine | null;
  resources: ColonyResources;
  wave: WaveInfo;
  selectedAnts: AntEntity[];
  selectedBuilding: BuildingEntity | null;
  upgrades: UpgradesState;
  queenResearchQueue: ResearchQueueItem[];
  commandSubmenu: CommandSubmenu;
  onChangeCommandSubmenu: (submenu: CommandSubmenu) => void;
  queenHp: number;
  maxQueenHp: number;
  queenEnergy: number;
  maxQueenEnergy: number;
  stealthHarvesterCount: number;
  passiveHarvesterCount: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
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
  queenMiningMode?: boolean;
  commandCursor?: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null;
  supportLinkSourceId?: string | null;
  rallyPointSourceId?: string | null;
  rallyPlacementMode?: 'rally' | 'patrol' | null;
  patrolDraftCount?: number;
  storageDepotCount?: number;
  harvesterCount?: number;
  harvesterBuiltCount?: number;
  pendingBuildsCount?: number;
  controlGroups?: Record<number, number>;
  keybinds?: KeybindMap;
  cameraPresetSetting?: CameraPresetSetting;
  fogOfWarDefault?: boolean;
}

const TEAM_COLORS: Record<string, { label: string; text: string; bg: string; border: string }> = {
  red: { label: 'Rouge', text: 'text-rose-400', bg: 'bg-rose-500', border: 'border-rose-500/60' },
  blue: { label: 'Bleue', text: 'text-sky-400', bg: 'bg-sky-500', border: 'border-sky-500/60' },
  green: { label: 'Verte', text: 'text-emerald-400', bg: 'bg-emerald-500', border: 'border-emerald-500/60' },
  purple: { label: 'Violette', text: 'text-purple-400', bg: 'bg-purple-500', border: 'border-purple-500/60' },
};

const CASTE_META: Record<
  AntCaste,
  { label: string; fireLabel?: string; color: string }
> = {
  worker: { label: 'Ouvrière', color: 'text-emerald-300' },
  soldier: { label: 'Soldat', color: 'text-rose-300' },
  spitter: { label: 'Cracheuse', color: 'text-lime-300' },
  titan: { label: 'Titan', fireLabel: 'Titan Cracheur', color: 'text-indigo-300' },
  queen: { label: 'Reine', fireLabel: 'Reine de Feu', color: 'text-amber-300' },
  temp_guard: { label: 'Garde', color: 'text-purple-300' },
};

export const HUD: React.FC<HUDProps> = ({
  engine,
  resources,
  wave,
  selectedAnts,
  selectedBuilding,
  upgrades,
  queenResearchQueue,
  commandSubmenu,
  onChangeCommandSubmenu,
  queenHp,
  maxQueenHp,
  queenEnergy,
  maxQueenEnergy,
  stealthHarvesterCount,
  passiveHarvesterCount,
  isMuted,
  onToggleMute,
  onPause,
  showControlsHelp = false,
  onToggleControlsHelp,
  gameMode = 'waves',
  playerTeam = 'red',
  ctfScores = { red: 0, blue: 0, green: 0, purple: 0 },
  flagCarrierTeam = null,
  pvpQueens = [],
  queenType = 'standard',
  queenMiningMode = true,
  commandCursor = null,
  supportLinkSourceId = null,
  rallyPointSourceId = null,
  rallyPlacementMode = null,
  patrolDraftCount = 0,
  storageDepotCount = 0,
  harvesterCount = 0,
  harvesterBuiltCount = 0,
  pendingBuildsCount = 0,
  controlGroups = {},
  keybinds = DEFAULT_KEYBINDS,
  cameraPresetSetting,
  fogOfWarDefault,
}) => {
  const isFireQueen = queenType === 'fire';
  const [touchMode, setTouchMode] = useState<'action' | 'select' | 'pan'>('action');
  const [mobileTab, setMobileTab] = useState<'commands' | 'info' | 'units'>('commands');
  const [isMobileDockCollapsed, setIsMobileDockCollapsed] = useState<boolean>(false);
  const [showMobileMinimap, setShowMobileMinimap] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isFogActive, setIsFogActive] = useState<boolean>(engine?.isFogOfWarEnabled ?? fogOfWarDefault ?? true);
  const [cameraPreset, setCameraPreset] = useState<'tactical' | 'cinematic'>(
    engine?.getCameraViewPreset?.() ?? cameraPresetSetting ?? 'tactical'
  );
  const [isShiftQueueActive, setIsShiftQueueActive] = useState<boolean>(false);
  const lastCasteClickRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const lastControlGroupClickRef = useRef<{ slot: number; time: number }>({ slot: -1, time: 0 });
  const isAndroidPlatform = getBuildMeta().platform === 'android';

  const handleControlGroupClick = (slot: number, count: number) => {
    if (!engine) return;
    if (count > 0) {
      const now = performance.now();
      const isDoubleClick =
        lastControlGroupClickRef.current.slot === slot &&
        now - lastControlGroupClickRef.current.time < 380;
      lastControlGroupClickRef.current = { slot, time: now };
      engine.selectControlGroup(slot, false, isDoubleClick);
    } else {
      engine.assignControlGroup(slot, false, false);
    }
  };

  const hasQueenSelected = !selectedBuilding && selectedAnts.some((a) => a.caste === 'queen');

  useEffect(() => {
    if (cameraPresetSetting) {
      setCameraPreset(cameraPresetSetting);
    }
  }, [cameraPresetSetting]);

  useEffect(() => {
    if (fogOfWarDefault !== undefined) {
      setIsFogActive(fogOfWarDefault);
    }
  }, [fogOfWarDefault]);

  // Auto-reset Queen submenu when selection leaves the Queen or switches to a building
  useEffect(() => {
    if (!hasQueenSelected && commandSubmenu !== 'root') {
      onChangeCommandSubmenu('root');
    }
  }, [hasQueenSelected, commandSubmenu, onChangeCommandSubmenu]);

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

  // Live colony caste counts for player team (used in mobile unit picker & idle readout)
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

  const selectedCasteCounts = selectedAnts.reduce<Partial<Record<AntCaste, number>>>((acc, ant) => {
    acc[ant.caste] = (acc[ant.caste] || 0) + 1;
    return acc;
  }, {});
  const selectedCastesList = Object.entries(selectedCasteCounts) as Array<[AntCaste, number]>;
  const isSingleCasteSelected = (caste: AntCaste) =>
    selectedAnts.length > 0 && selectedAnts.every((a) => a.caste === caste);

  const activeBuildConfig = engine?.buildMode ? BUILDING_CONFIGS[engine.buildMode] : null;
  const armorReductionPct = getArmorReductionPercent(upgrades.globalArmorLevel);

  // =========================================================================
  // CENTER CONSOLE INSPECTOR (Left: Stats · Right: 3-Slot Research Queue)
  // =========================================================================
  const renderBuildingCenterPanel = (b: BuildingEntity, compact = false) => {
    const hpPct = Math.max(0, Math.min(100, (b.hp / Math.max(1, b.maxHp)) * 100));
    const unitTotal = (b.purchasedUnitCount || 0) + 1;
    const isTurret = b.type === 'turret';
    const localQueue = b.researchQueue || [];
    const isTurretUpgrading = isTurret && localQueue.length > 0;
    const turretStats = isTurret ? calculateTurretStats(b) : null;
    const buildingRegenPerSec = calculateBuildingRegenPerSec(b);

    const showRightQueue = isTurret || localQueue.length > 0 || (b.type === 'titan_chamber' && b.isProducingTitan);

    return (
      <div
        className={
          !compact && showRightQueue
            ? 'grid grid-cols-[1fr_204px] gap-3 h-full items-stretch'
            : 'flex flex-col gap-2 h-full justify-between'
        }
      >
        {/* Left: Building Identity, Vitality & Live Stats */}
        <div className="flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-xs font-bold text-amber-200 tracking-wider uppercase truncate">
                {b.name.replace(/\s*\([^)]*\)/g, '')}
              </span>
              <span className="df-kbd text-[9px] font-mono px-1.5 py-0.5 rounded tabular-nums shrink-0">
                {b.tileWidth}×{b.tileHeight}
              </span>
              {!isTurret && buildingRegenPerSec > 0 && (
                <span className="df-kbd text-[9px] font-mono px-1.5 py-0.5 rounded text-emerald-300 border-emerald-500/45 tabular-nums shrink-0">
                  +{buildingRegenPerSec} PV/s
                </span>
              )}
            </div>
            <span className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums shrink-0">
              {Math.ceil(b.hp)}/{b.maxHp} PV
            </span>
          </div>

          {/* HP Progress Bar */}
          <div className="df-hud-bar w-full h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                hpPct > 50
                  ? 'bg-gradient-to-r from-emerald-600 to-emerald-400'
                  : hpPct > 25
                    ? 'bg-gradient-to-r from-amber-600 to-amber-400'
                    : 'bg-gradient-to-r from-rose-700 to-rose-400'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Building Specific Telemetry */}
          {isTurret && turretStats && (
            <div className="flex flex-col gap-1.5">
              {isTurretUpgrading && (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-rose-950/85 border border-rose-500/65 text-rose-200 text-[10px] font-mono font-bold">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="truncate">AMÉLIORATION · TIR DÉSACTIVÉ</span>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-stone-400 tabular-nums">
                <span>
                  DGT <strong className="text-sky-200">{turretStats.damage}</strong>
                </span>
                <span>
                  PORTÉE <strong className="text-sky-200">{turretStats.range}</strong>
                </span>
                <span>
                  RÉGÉN <strong className="text-emerald-300">+{turretStats.regenPerSec}/s</strong>
                </span>
              </div>
            </div>
          )}

          {b.type === 'defense_nest' && (
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono tabular-nums">
              <span className="df-kbd px-2 py-1 rounded text-amber-200 border-amber-500/45">
                GARDES{' '}
                <strong className="text-amber-100">
                  {b.spawnedUnitIds?.length ?? 0}/{calculateDefenseNestMaxGuards(b)}
                </strong>
              </span>
              <span
                className={`df-kbd px-2 py-1 rounded ${
                  b.hasSlowUpgrade ? 'text-purple-200 border-purple-500/60' : 'text-stone-300'
                }`}
              >
                {b.hasSlowUpgrade ? 'Bave ralentissante active' : 'Sans bave'}
              </span>
            </div>
          )}

          {b.type === 'harvester' && (() => {
            const prodMult = getHarvesterProductionMultiplier(b.harvesterProductionLevel || 0);
            const bufCap = b.localFoodCapacity || getHarvesterLocalFoodCap(b.harvesterProductionLevel || 0);
            const siphonPer4s = 2 * prodMult;
            return (
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono tabular-nums">
                <span
                  className={`df-kbd px-2 py-1 rounded ${
                    b.specialization === 'stealth_worker'
                      ? 'text-cyan-300'
                      : b.specialization === 'passive_siphon'
                        ? 'text-purple-300'
                        : 'text-emerald-300'
                  }`}
                >
                  {b.specialization === 'stealth_worker'
                    ? 'Spécialisation : Ouvrier furtif souterrain'
                    : b.specialization === 'passive_siphon'
                      ? `Spécialisation : Siphon passif (+${siphonPer4s} N / 4s)`
                      : 'Forager Nest standard · 1 ouvrière'}
                </span>
                <span
                  className={`df-kbd px-2 py-1 rounded ${
                    prodMult > 1 ? 'text-emerald-200 border-emerald-500/55' : 'text-stone-300'
                  }`}
                >
                  PROD <strong className="text-emerald-100">×{prodMult}</strong>
                </span>
                {storageDepotCount > 0 && (
                  <span className="df-kbd px-2 py-1 rounded text-amber-200 border-amber-500/45">
                    TAMPON{' '}
                    <strong className="text-amber-100">
                      {Math.floor(b.localFood || 0)}/{bufCap} N
                    </strong>
                  </span>
                )}
              </div>
            );
          })()}

          {b.type === 'storage_depot' && (
            <div className="flex flex-col gap-1.5 text-[10px] font-mono tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span className="df-kbd px-2 py-1 rounded text-amber-200 border-amber-500/45">
                  CAP{' '}
                  <strong className="text-amber-100">
                    {calculateStorageDepotCapacity(b).toLocaleString('fr-FR')} N
                  </strong>{' '}
                  (P{getStorageDepotEffectiveTier(b)}/{b.storageTierLevel || 0})
                </span>
                <span className="df-kbd px-2 py-1 rounded text-emerald-200">
                  PORTEURS{' '}
                  <strong>
                    {b.spawnedUnitIds?.length ?? 0}/{calculateStorageDepotMaxWorkers(b)}
                  </strong>
                </span>
                {calculateStorageDepotWaveUpkeep(b) > 0 && (
                  <span
                    className={`df-kbd px-2 py-1 rounded ${
                      b.storageUpkeepPaused
                        ? 'text-rose-200 border-rose-500/70 bg-rose-950/60'
                        : 'text-sky-200'
                    }`}
                  >
                    {b.storageUpkeepPaused
                      ? `VEILLE PALIER 4 (${calculateStorageDepotWaveUpkeep(b)} N requis)`
                      : `Entretien ${calculateStorageDepotWaveUpkeep(b)} N / vague`}
                  </span>
                )}
              </div>
            </div>
          )}

          {b.type === 'support_bastion' && (
            <div className="flex flex-col gap-1.5 text-[10px] font-mono tabular-nums">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`df-kbd px-2 py-1 rounded ${
                    (b.internalFood || 0) > 0
                      ? 'text-cyan-200 border-cyan-500/55'
                      : 'text-rose-200 border-rose-500/70 bg-rose-950/60'
                  }`}
                >
                  BOUCLIER{' '}
                  <strong>
                    {(b.internalFood || 0) > 0
                      ? `-${Math.round(calculateSupportMitigationRatio(b) * 100)}%`
                      : '0% (VIDE)'}
                  </strong>
                </span>
                <span className="df-kbd px-2 py-1 rounded text-amber-200">
                  LIENS{' '}
                  <strong>
                    {b.linkedBuildingIds?.length || 0}/{calculateSupportMaxLinks(b)}
                  </strong>{' '}
                  (1 bloc)
                </span>
                <span className="df-kbd px-2 py-1 rounded text-cyan-200">
                  RÉSERVOIR{' '}
                  <strong>
                    {Math.floor(b.internalFood || 0)}/{calculateSupportInternalFoodCap(b)} N
                  </strong>
                </span>
              </div>
              <div className="df-hud-bar w-full h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    (b.internalFood || 0) > 0
                      ? 'bg-gradient-to-r from-cyan-600 to-sky-300'
                      : 'bg-rose-600'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      ((b.internalFood || 0) / Math.max(1, calculateSupportInternalFoodCap(b))) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {(b.type === 'soldier_chamber' || b.type === 'spitter_den') && (
            <div className="flex items-center gap-3 text-[10px] font-mono text-stone-400 tabular-nums">
              <span>
                CAPACITÉ <strong className="text-amber-100">{unitTotal}/11</strong>
              </span>
              <span>
                TYPE{' '}
                <strong className={b.type === 'soldier_chamber' ? 'text-rose-300' : 'text-lime-300'}>
                  {b.type === 'soldier_chamber' ? 'Soldats' : 'Cracheuses'}
                </strong>
              </span>
            </div>
          )}

          {b.type === 'titan_chamber' && (
            <div className="flex items-center gap-3 text-[10px] font-mono text-stone-400">
              <span>
                COLOSSE{' '}
                <strong className={isFireQueen ? 'text-orange-300' : 'text-indigo-300'}>
                  {isFireQueen ? 'Titan Cracheur' : 'Garde Titan'}
                </strong>
              </span>
              {!b.isProducingTitan && <span className="text-stone-500">Prêt à forger (200 N)</span>}
            </div>
          )}

          {b.type === 'mucus_spreader' && (
            <div className="text-[10px] font-mono">
              <span
                className={`df-kbd px-2 py-1 rounded ${
                  b.isActive === false ? 'text-amber-300' : 'text-fuchsia-300'
                }`}
              >
                {b.isActive === false
                  ? 'En pause (Nourr. < 2) · Rayon 3,5 blocs'
                  : 'Mucus actif · Rayon 3,5 blocs · 2 N / 4s'}
              </span>
            </div>
          )}
        </div>

        {/* Right: Local Research Queue (Turret or Any Building researching Regen) or Titan Incubation */}
        {(isTurret || localQueue.length > 0) && (
          <ResearchQueuePanel
            title={isTurret ? 'Amélior. Tourelle' : 'Amélior. Bâtiment'}
            queue={localQueue}
            onCancel={(idx) => engine?.cancelBuildingResearch(b.id, idx)}
            accent={isTurret ? 'sky' : 'gold'}
            emptyLabel="Tourelle opérationnelle"
            compact={compact}
          />
        )}

        {b.type === 'titan_chamber' && b.isProducingTitan && localQueue.length === 0 && (
          <div
            className={`flex flex-col justify-center gap-2 ${
              compact ? 'pt-2 border-t border-amber-900/40' : 'pl-3 border-l border-amber-900/45'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="font-display font-bold uppercase tracking-wider text-indigo-300">
                Éclosion {isFireQueen ? 'Titan Feu' : 'Titan'}
              </span>
              <span className="text-indigo-200 font-bold tabular-nums">
                {Math.ceil(b.titanProductionTimer || 0)}s
              </span>
            </div>
            <div className="df-hud-bar w-full h-2.5 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 to-purple-300 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    (1 - (b.titanProductionTimer || 0) / (b.titanProductionDuration || 15)) * 100
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderUnitCenterPanel = (compact = false) => {
    if (selectedAnts.length === 0) {
      return (
        <div className="flex flex-col justify-between h-full gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-bold tracking-[0.14em] uppercase text-amber-200/95">
              Aucune sélection
            </span>
            <span className="df-kbd px-2 py-0.5 rounded text-[10px] font-mono text-amber-200/90 tabular-nums">
              {playerAnts.length} unités actives
            </span>
          </div>
          <p className="text-[11px] text-stone-400 leading-relaxed">
            Appuyez sur <kbd className="df-kbd px-1.5 py-0.5 rounded text-[10px] text-amber-200">{formatKeyCode(keybinds.selectQueen)}</kbd> ou{' '}
            <kbd className="df-kbd px-1.5 py-0.5 rounded text-[10px] text-amber-200">{formatKeyCode(keybinds.selectQueenAlt)}</kbd> pour sélectionner la Reine, bâtir et lancer vos améliorations.
          </p>
          <div className="flex items-center gap-3 text-[10px] font-mono text-stone-400 tabular-nums">
            <span>
              OUVR. <strong className="text-emerald-300">{workerCount}</strong>
            </span>
            <span>
              SOLD. <strong className="text-rose-300">{soldierCount}</strong>
            </span>
            <span>
              CRACH. <strong className="text-lime-300">{spitterCount}</strong>
            </span>
            <span>
              TITANS <strong className="text-indigo-300">{titanCount}</strong>
            </span>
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
          : single.caste === 'spitter' && single.spitterForm === 'heavy'
            ? 'Artilleur Lourd'
            : single.caste === 'spitter' && single.isMorphing
              ? 'Cocon Artilleur'
              : single.isCloaked
                ? `${singleMeta.label} Furtive`
                : singleMeta.label
        : '';
    const queuedCount = selectedAnts.reduce((sum, a) => sum + (a.orderQueue?.length || 0), 0);
    const singleRegen = single ? calculateUnitRegenPerSec(single.caste, upgrades) : 0;

    return (
      <div
        className={
          !compact && hasQueenSelected
            ? 'grid grid-cols-[1fr_204px] gap-3 h-full items-stretch'
            : 'flex flex-col justify-between h-full gap-2'
        }
      >
        {/* Left: Unit / Squad Stats */}
        {single ? (
          <div className="flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`font-display text-xs font-bold tracking-wider uppercase truncate ${
                    singleMeta?.color || 'text-amber-200'
                  }`}
                >
                  {singleName}
                </span>
                <span className="df-kbd text-[9px] font-mono px-1.5 py-0.5 rounded uppercase shrink-0">
                  {single.isMorphing
                    ? 'MUTATION'
                    : single.commandMode === 'hold'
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
                  <span className="df-kbd text-[9px] font-mono px-1.5 py-0.5 rounded text-cyan-300 tabular-nums shrink-0">
                    +{queuedCount} file
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums shrink-0">
                {Math.ceil(single.hp)}/{single.maxHp} PV
              </span>
            </div>

            {/* HP, Queen Energy & Spitter Morph Cocoon Bars */}
            <div className="flex flex-col gap-1.5">
              <div className="df-hud-bar w-full h-2 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
                  style={{
                    width: `${Math.max(0, Math.min(100, (single.hp / Math.max(1, single.maxHp)) * 100))}%`,
                  }}
                />
              </div>

              {single.isMorphing && (
                <div className="flex items-center gap-2">
                  <div className="df-hud-bar flex-1 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-lime-500 to-amber-300 transition-all"
                      style={{
                        width: `${Math.max(
                          4,
                          Math.min(
                            100,
                            (1 - (single.morphTimer ?? 0) / Math.max(0.1, single.morphDuration || 4)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="text-[10px] font-mono font-bold text-lime-300 tabular-nums shrink-0">
                    ŒUF {Math.max(0, single.morphTimer ?? 0).toFixed(1)}s
                  </span>
                </div>
              )}

              {single.caste === 'queen' && (
                <div className="flex items-center gap-2">
                  <div className="df-hud-bar flex-1 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-600 to-sky-300 transition-all"
                      style={{ width: `${queenEnergyPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono font-bold text-cyan-200 tabular-nums shrink-0">
                    {Math.floor(queenEnergy)}/{maxQueenEnergy} ÉN
                  </span>
                </div>
              )}
            </div>

            {/* Stat Telemetry Row */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-stone-400 tabular-nums">
              <span>
                DGT <strong className="text-amber-100">{Math.round(single.damage)}</strong>
              </span>
              <span>
                VIT{' '}
                <strong
                  className={
                    single.caste === 'queen' && single.speed > 45
                      ? 'text-fuchsia-300'
                      : 'text-amber-100'
                  }
                >
                  {Math.round(single.speed)}
                </strong>
                {single.caste === 'queen' && single.speed > 45 && (
                  <span className="ml-1 text-[9px] text-fuchsia-300/90">(mucus)</span>
                )}
              </span>
              <span>
                PORTÉE <strong className="text-amber-100">{Math.round(single.range)}</strong>
              </span>
              <span>
                ARM{' '}
                <strong
                  className={
                    (single.caste === 'temp_guard'
                      ? getArmorReductionPercent(
                          Math.min(DEFENSE_GUARD_MAX_UPGRADE_LEVEL, upgrades.globalArmorLevel)
                        )
                      : armorReductionPct) > 0
                      ? 'text-sky-300'
                      : 'text-stone-300'
                  }
                >
                  -
                  {single.caste === 'temp_guard'
                    ? getArmorReductionPercent(
                        Math.min(DEFENSE_GUARD_MAX_UPGRADE_LEVEL, upgrades.globalArmorLevel)
                      )
                    : armorReductionPct}
                  %
                </strong>
              </span>
              {single.caste === 'spitter' && single.spitterForm === 'heavy' && (
                <span>
                  MORTIER <strong className="text-lime-300">ZONE</strong>
                </span>
              )}
              {singleRegen > 0 && (
                <span>
                  RÉGÉN <strong className="text-emerald-300">+{singleRegen}/s</strong>
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-display font-bold tracking-wider uppercase text-amber-200 tabular-nums">
                Escouade · {selectedAnts.length} unités
              </span>
              {queuedCount > 0 && (
                <span className="text-[10px] font-mono text-cyan-300 tabular-nums">
                  {queuedCount} ordres en file
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedCastesList.map(([caste, count]) => {
                const meta = CASTE_META[caste];
                const label = isFireQueen && meta.fireLabel ? meta.fireLabel : meta.label;
                return (
                  <button
                    key={caste}
                    tabIndex={-1}
                    onClick={blurThen(() => engine?.selectAllOfCaste(caste, false))}
                    className={`df-hud-btn px-2 py-1 text-[10px] font-mono font-semibold cursor-pointer ${meta.color} tabular-nums`}
                    title={`Isoler uniquement les ${label}s`}
                  >
                    {label} ×{count}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono text-stone-400 tabular-nums">
              <span>
                ARMURE{' '}
                <strong className={armorReductionPct > 0 ? 'text-sky-300' : 'text-stone-300'}>
                  {armorReductionPct > 0 ? `-${armorReductionPct}%` : '0%'}
                </strong>
              </span>
              {upgrades.unitRegenLevel > 0 && (
                <span>
                  RÉGÉN <strong className="text-emerald-300">Niv.{upgrades.unitRegenLevel}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Right: Queen 3-Slot Colony Research Queue */}
        {hasQueenSelected && (
          <ResearchQueuePanel
            title="Recherches"
            queue={queenResearchQueue}
            onCancel={(idx) => engine?.cancelQueenResearch(idx)}
            accent="gold"
            emptyLabel="Aucune recherche"
            compact={compact}
          />
        )}
      </div>
    );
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
          className={`pointer-events-auto df-hud-panel flex items-center gap-3 px-3.5 py-2 cursor-pointer transition-all hover:brightness-110 active:translate-y-px whitespace-nowrap ${
            isFireQueen ? 'border-orange-500/70' : 'border-amber-600/70'
          }`}
          title="Sélectionner et centrer la Reine [Espace / ² / F1]"
        >
          <div className="flex items-center gap-1.5">
            {isFireQueen ? (
              <Flame className="w-4 h-4 text-orange-400 shrink-0" />
            ) : (
              <Crown className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span
              className={`font-display text-xs font-bold tracking-[0.14em] uppercase ${
                isFireQueen ? 'text-orange-200' : 'text-amber-200'
              }`}
            >
              {isFireQueen ? 'Reine de Feu' : 'Reine'}
            </span>
          </div>

          <div className="h-5 w-px bg-amber-800/50" />

          {/* HP bar */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-amber-300/75 uppercase">PV</span>
            <div className="df-hud-bar w-20 h-2 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  isFireQueen
                    ? 'bg-gradient-to-r from-orange-600 to-amber-400'
                    : queenHpPct > 35
                      ? 'bg-gradient-to-r from-emerald-600 to-lime-400'
                      : 'bg-gradient-to-r from-rose-700 to-rose-400'
                }`}
                style={{ width: `${queenHpPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono font-bold text-amber-50 tabular-nums">
              {Math.ceil(queenHp)}/{maxQueenHp}
            </span>
          </div>

          {/* Energy bar */}
          <div className="flex items-center gap-1.5">
            <Zap className={`w-3 h-3 shrink-0 ${canQueenBreak ? 'text-cyan-400' : 'text-stone-500'}`} />
            <div className="df-hud-bar w-16 h-2 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-600 to-sky-300 transition-all duration-150"
                style={{ width: `${queenEnergyPct}%` }}
              />
            </div>
            <span className="text-[11px] font-mono font-bold text-cyan-200 tabular-nums">
              {Math.floor(queenEnergy)}/{maxQueenEnergy}
            </span>
          </div>
        </button>

        {/* Center: Economy & Match Objective Strip */}
        <div className="pointer-events-auto df-hud-panel flex items-center gap-3.5 px-4 py-2 whitespace-nowrap">
          {/* Food hero counter */}
          <div
            className="flex items-center gap-1.5"
            title={`Nourriture stockée : ${Math.floor(resources.food)} / ${resources.maxFood ?? BASE_NO_DEPOT_FOOD_CAP} N (${storageDepotCount}/3 Greniers)`}
          >
            <span className="font-display text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-300/90">
              Nourr.
            </span>
            <span
              className={`text-sm font-mono font-bold tabular-nums ${
                resources.food >= (resources.maxFood ?? BASE_NO_DEPOT_FOOD_CAP)
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }`}
              data-testid="hud-food"
            >
              {Math.floor(resources.food)}
              <span className="text-[11px] font-semibold text-stone-400">
                /{resources.maxFood ?? BASE_NO_DEPOT_FOOD_CAP} N
              </span>
            </span>
          </div>

          <div className="h-4 w-px bg-amber-800/50" />

          {/* Population */}
          <div className="flex items-center gap-1.5" title="Population de fourmis">
            <Bug className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="text-xs font-mono font-bold text-amber-100 tabular-nums">
              {resources.population} / {resources.maxPopulation}
            </span>
          </div>

          <div className="h-4 w-px bg-amber-800/50" />

          {/* Mode Readout */}
          {gameMode === 'waves' && (
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="font-display text-amber-200 font-bold tracking-wider uppercase text-[11px]">
                Vague {wave.waveNumber}/{wave.totalWaves}
              </span>
              {wave.isWaveActive ? (
                <span className="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-500/70 text-rose-200 text-[11px] font-bold flex items-center gap-1 shadow-inner">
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
                <span className="df-kbd text-[10px] px-1.5 py-0.5 rounded text-amber-200">
                  Porteur : {TEAM_COLORS[flagCarrierTeam]?.label || flagCarrierTeam}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Right: Clean Utility Buttons (No Evolution button — all upgrades go via Queen/Buildings) */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            tabIndex={-1}
            onClick={blurThen(toggleCameraAngle)}
            className={`df-hud-btn px-2.5 py-2 text-[11px] font-mono font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              cameraPreset === 'cinematic' ? 'df-hud-btn-sky' : 'text-amber-200'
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
            className={`df-btn-icon p-2 cursor-pointer ${
              isFogActive ? 'text-emerald-300' : 'text-stone-500'
            }`}
            title={isFogActive ? 'Brouillard de guerre : Actif' : 'Brouillard de guerre : Désactivé'}
            aria-label="Brouillard de guerre"
          >
            {isFogActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(() => onToggleControlsHelp?.())}
            className={`df-btn-icon p-2 cursor-pointer ${
              showControlsHelp ? 'border-amber-400 text-amber-200' : ''
            }`}
            title="Afficher les raccourcis clavier [? / F9]"
            aria-label="Raccourcis clavier"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(toggleFullscreen)}
            className="df-btn-icon p-2 cursor-pointer"
            title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            aria-label="Plein écran"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(onToggleMute)}
            className="df-btn-icon p-2 cursor-pointer"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label="Son"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            tabIndex={-1}
            onClick={blurThen(onPause)}
            className="df-btn-icon p-2 cursor-pointer"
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
          className="pointer-events-auto df-hud-panel flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isFireQueen ? (
            <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          ) : (
            <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          )}
          <span className="text-emerald-300 font-bold">
            {Math.floor(resources.food)}/{resources.maxFood ?? BASE_NO_DEPOT_FOOD_CAP}N
          </span>
          <span className="text-amber-700/80">·</span>
          <span className="text-amber-200 font-semibold">
            {resources.population}/{resources.maxPopulation}
          </span>
          <span className="text-amber-700/80">·</span>
          <span className="text-cyan-300 font-semibold">{Math.floor(queenEnergy)}ÉN</span>
        </button>

        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          {gameMode === 'waves' && (
            <span className="df-hud-panel px-2 py-1.5 text-[10px] font-mono font-bold text-amber-200 tabular-nums whitespace-nowrap">
              V{wave.waveNumber} {wave.isWaveActive ? `${wave.enemyCount}!` : formatTime(wave.timeRemaining)}
            </span>
          )}
          <button
            tabIndex={-1}
            onClick={blurThen(toggleCameraAngle)}
            className={`df-btn-icon p-1.5 cursor-pointer ${
              cameraPreset === 'cinematic' ? 'text-sky-300 border-sky-500/70' : 'text-amber-200'
            }`}
            title="Basculer l'angle de la caméra 3D"
            aria-label="Angle caméra 3D"
          >
            <Video className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(toggleFog)}
            className={`df-btn-icon p-1.5 cursor-pointer ${
              isFogActive ? 'text-emerald-300' : 'text-stone-500'
            }`}
            aria-label="Brouillard de guerre"
          >
            {isFogActive ? <Eye className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <EyeOff className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(onToggleMute)}
            className="df-btn-icon p-1.5 cursor-pointer"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label="Son"
          >
            {isMuted ? (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>
          <button
            tabIndex={-1}
            onClick={blurThen(onPause)}
            className="df-btn-icon p-1.5 cursor-pointer"
            aria-label="Pause"
          >
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </header>

      {/* =================================================================== */}
      {/* 3. CONTEXTUAL BUILD / COMMAND CURSOR / QUEEN BUILD QUEUE BANNER      */}
      {/* =================================================================== */}
      {(activeBuildConfig || commandCursor || supportLinkSourceId || rallyPointSourceId || pendingBuildsCount > 0) && (
        <div
          className="pointer-events-none fixed inset-x-0 z-30 px-2 flex flex-col items-center gap-1"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 3.1rem)' }}
        >
          {supportLinkSourceId && (
            <div
              data-testid="support-link-banner"
              className="pointer-events-auto df-hud-panel flex items-center gap-1.5 lg:gap-3 px-2 lg:px-3.5 py-1 lg:py-1.5 border-cyan-500/85 text-[10px] lg:text-xs max-w-[94vw]"
            >
              <Link2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="font-display font-bold tracking-wider uppercase text-cyan-200 shrink-0">
                <span className="inline lg:hidden">Liaison</span>
                <span className="hidden lg:inline">Liaison Soutien</span>
              </span>
              <span className="inline lg:hidden text-[10px] text-stone-300 font-mono truncate">
                Touchez un bât. adjacent
              </span>
              <span className="hidden lg:inline text-[11px] text-stone-300 font-mono whitespace-nowrap">
                Cliquez sur un bâtiment allié adjacent (1 bloc max) · Clic D / Échap : annuler
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.cancelSupportLinkMode())}
                className="df-hud-btn df-hud-btn-sky px-2 lg:px-2.5 py-0.5 text-[10px] lg:text-[11px] font-semibold cursor-pointer shrink-0"
              >
                Terminer
              </button>
            </div>
          )}

          {rallyPointSourceId && (
            <div
              data-testid="rally-point-banner"
              className={`pointer-events-auto df-hud-panel flex items-center gap-1.5 lg:gap-3 px-2 lg:px-3.5 py-1 lg:py-1.5 text-[10px] lg:text-xs max-w-[94vw] ${
                rallyPlacementMode === 'patrol' ? 'border-sky-500/85' : 'border-amber-500/85'
              }`}
            >
              {rallyPlacementMode === 'patrol' ? (
                <>
                  <Repeat className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span className="font-display font-bold tracking-wider uppercase text-sky-200 shrink-0">
                    <span className="inline lg:hidden">
                      {patrolDraftCount === 0
                        ? 'Patrouille'
                        : patrolDraftCount === 1
                          ? 'Patr. (A)'
                          : `Patr. (A→${String.fromCharCode(64 + patrolDraftCount)})`}
                    </span>
                    <span className="hidden lg:inline">
                      {patrolDraftCount === 0
                        ? 'Patrouille Multi-Points'
                        : patrolDraftCount === 1
                          ? 'Patrouille · Point A posé'
                          : `Patrouille · ${patrolDraftCount} points (A→${String.fromCharCode(64 + patrolDraftCount)})`}
                    </span>
                  </span>
                  <span className="inline lg:hidden text-[10px] text-stone-300 font-mono whitespace-nowrap">
                    {patrolDraftCount === 0
                      ? 'Posez pt A (min 2)'
                      : patrolDraftCount === 1
                        ? 'Posez pt B'
                        : `${patrolDraftCount} pts · +pt`}
                  </span>
                  <span className="hidden lg:inline text-[11px] text-stone-300 font-mono whitespace-nowrap">
                    {patrolDraftCount === 0
                      ? 'Cliquez pour poser le point A (min. 2 points : A → B...)'
                      : patrolDraftCount === 1
                        ? 'Posez au moins le point B pour activer la patrouille'
                        : 'Cliquez pour ajouter un point (C, D...) · Clic D ou Terminer'}
                  </span>
                  {patrolDraftCount >= 2 ? (
                    <button
                      tabIndex={-1}
                      onClick={blurThen(() => engine?.finishPatrolRallyMode())}
                      className="df-hud-btn df-hud-btn-sky px-2 lg:px-2.5 py-0.5 text-[10px] lg:text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Terminer
                    </button>
                  ) : (
                    <button
                      tabIndex={-1}
                      onClick={blurThen(() => engine?.cancelRallyPointMode())}
                      className="df-hud-btn df-hud-btn-crimson px-2 lg:px-2.5 py-0.5 text-[10px] lg:text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Annuler
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Flag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="font-display font-bold tracking-wider uppercase text-amber-200 shrink-0">
                    <span className="inline lg:hidden">Rallier</span>
                    <span className="hidden lg:inline">Point de Ralliement</span>
                  </span>
                  <span className="inline lg:hidden text-[10px] text-stone-300 font-mono truncate">
                    Touchez la carte
                  </span>
                  <span className="hidden lg:inline text-[11px] text-stone-300 font-mono whitespace-nowrap">
                    Cliquez sur la carte (les nouvelles unités s’y rassemblent) · Clic D / Échap : annuler
                  </span>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => engine?.cancelRallyPointMode())}
                    className="df-hud-btn df-hud-btn-crimson px-2 lg:px-2.5 py-0.5 text-[10px] lg:text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Annuler
                  </button>
                </>
              )}
            </div>
          )}

          {activeBuildConfig && (
            <div className="pointer-events-auto df-hud-panel flex items-center gap-2 lg:gap-3 px-2.5 lg:px-3.5 py-1 lg:py-1.5 border-amber-500/80 text-[11px] lg:text-xs whitespace-nowrap">
              <Hammer className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-display font-bold tracking-wider uppercase text-amber-200">
                {activeBuildConfig.name}
              </span>
              <span className="inline lg:hidden text-[10px] text-stone-300 font-mono">
                Touchez la carte
              </span>
              <span className="hidden lg:inline text-[11px] text-stone-300 font-mono">
                La Reine se déplacera pour bâtir · Maj + Clic : enchaîner · Clic D / Échap : annuler
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.cancelBuildMode())}
                className="df-hud-btn df-hud-btn-crimson px-2 lg:px-2.5 py-0.5 text-[10px] lg:text-[11px] font-semibold cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}

          {!activeBuildConfig && commandCursor && (
            <div
              data-testid="command-cursor-banner"
              className={`pointer-events-auto df-hud-panel flex items-center gap-2 lg:gap-3 px-2.5 lg:px-3.5 py-1 lg:py-1.5 text-[11px] lg:text-xs whitespace-nowrap ${
                commandCursor === 'break_wall'
                  ? 'border-amber-500/85'
                  : commandCursor === 'attack_move'
                    ? 'border-rose-500/80'
                    : commandCursor === 'patrol'
                      ? 'border-sky-500/80'
                      : 'border-emerald-500/80'
              }`}
            >
              {commandCursor === 'break_wall' && <Pickaxe className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
              {commandCursor === 'attack_move' && <Crosshair className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
              {commandCursor === 'patrol' && <Repeat className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
              {commandCursor === 'move' && <Navigation className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              <span
                className={`font-display font-bold tracking-wider uppercase ${
                  commandCursor === 'break_wall'
                    ? 'text-amber-200'
                    : commandCursor === 'attack_move'
                      ? 'text-rose-200'
                      : commandCursor === 'patrol'
                        ? 'text-sky-200'
                        : 'text-emerald-200'
                }`}
              >
                <span className="lg:hidden">
                  {commandCursor === 'break_wall'
                    ? 'Briser un Mur'
                    : commandCursor === 'attack_move'
                      ? 'Attaque-Mouv.'
                      : commandCursor === 'patrol'
                        ? 'Patrouille'
                        : 'Dégager'}
                </span>
                <span className="hidden lg:inline">
                  {commandCursor === 'break_wall'
                    ? `Mode Briser un Mur [${formatKeyCode(keybinds.queenBreakWall)}]`
                    : commandCursor === 'attack_move'
                      ? `Attaque-Mouvement [${formatKeyCode(keybinds.attackMove)}]`
                      : commandCursor === 'patrol'
                        ? `Patrouille [${formatKeyCode(keybinds.patrol)}]`
                        : `Dégager / Mouvement [${formatKeyCode(keybinds.moveDisengage)}]`}
                </span>
              </span>
              <span className="inline lg:hidden text-[10px] text-stone-300 font-mono">
                {commandCursor === 'break_wall'
                  ? 'Touchez un mur'
                  : commandCursor === 'attack_move'
                    ? 'Touchez la cible'
                    : commandCursor === 'patrol'
                      ? 'Touchez le point'
                      : 'Touchez la zone'}
              </span>
              <span className="hidden lg:inline text-[11px] text-stone-300 font-mono">
                {commandCursor === 'break_wall'
                  ? 'Clic Gauche sur un mur pour le briser · Maj+Clic : enchaîner · Clic D / Échap : annuler'
                  : commandCursor === 'attack_move'
                    ? 'Clic Gauche : attaquer en avançant · Clic D / Échap : annuler'
                    : commandCursor === 'patrol'
                      ? 'Clic Gauche : point de ronde · Clic D / Échap : annuler'
                      : 'Clic Gauche : dégager du combat sans riposter · Clic D / Échap : annuler'}
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.setCommandCursor(null))}
                className="df-hud-btn px-2 lg:px-2.5 py-0.5 text-stone-200 text-[10px] lg:text-[11px] font-semibold cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}

          {pendingBuildsCount > 0 && (
            <div className="pointer-events-auto df-hud-panel flex items-center gap-2 px-2.5 lg:px-3 py-1 border-amber-500/75 text-[10px] lg:text-[11px] font-mono whitespace-nowrap">
              <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="text-amber-200 font-semibold">
                Reine en route · {pendingBuildsCount} chantier{pendingBuildsCount > 1 ? 's' : ''}
              </span>
              <button
                tabIndex={-1}
                onClick={blurThen(() => engine?.cancelQueenPendingBuilds())}
                className="df-hud-btn df-hud-btn-crimson px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                title="Annuler les chantiers en attente et rembourser 100% de la nourriture"
              >
                Annuler (100% remb.)
              </button>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. CONTROLS & HOTKEYS CHEATSHEET MODAL ([?] or Keyboard button)      */}
      {/* =================================================================== */}
      {showControlsHelp && (
        <div
          className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
          onClick={() => onToggleControlsHelp?.()}
        >
          <div
            className="df-panel w-full max-w-2xl rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="df-hud-header flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 text-amber-300" />
                <h2 className="font-display text-sm font-bold tracking-[0.14em] uppercase text-amber-200">
                  Commandes & Raccourcis Tactiques
                </h2>
              </div>
              <button
                tabIndex={-1}
                onClick={blurThen(() => onToggleControlsHelp?.())}
                className="df-btn-icon p-1.5 cursor-pointer"
                aria-label="Fermer les raccourcis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-5 text-xs">
              <div className="space-y-2">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">
                  Caméra & Navigation
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Déplacer la caméra</span><kbd className="df-kbd px-1.5 rounded text-amber-200">ZQSD / Flèches</kbd></li>
                  <li className="flex justify-between gap-2"><span>Glisser la carte</span><kbd className="df-kbd px-1.5 rounded text-amber-200">Clic Droit / Molette</kbd></li>
                  <li className="flex justify-between gap-2"><span>Zoom tactique</span><kbd className="df-kbd px-1.5 rounded text-amber-200">Molette</kbd></li>
                  <li className="flex justify-between gap-2"><span>Sélectionner & centrer la Reine</span><kbd className="df-kbd px-1.5 rounded text-amber-200">{formatKeyCode(keybinds.selectQueen)} / {formatKeyCode(keybinds.selectQueenAlt)} / F1</kbd></li>
                  <li className="flex justify-between gap-2"><span>Centrer sur sélection</span><kbd className="df-kbd px-1.5 rounded text-amber-200">{formatKeyCode(keybinds.centerSelection)}</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                  Sélection & Groupes
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Castes : Ouvr. / Sold. / Crach. / Tit.</span><kbd className="df-kbd px-1.5 rounded text-emerald-200">1 / 2 / 3 / 4</kbd></li>
                  <li className="flex justify-between gap-2"><span>Créer / Ajouter groupe (10 max)</span><kbd className="df-kbd px-1.5 rounded text-amber-200">Shift + 1..9 / 0</kbd></li>
                  <li className="flex justify-between gap-2"><span>Remplacer / Voler groupe</span><kbd className="df-kbd px-1.5 rounded text-amber-200">Ctrl / Alt + 1..0</kbd></li>
                  <li className="flex justify-between gap-2"><span>Rappeler groupe (x2 centrer)</span><kbd className="df-kbd px-1.5 rounded text-amber-200">1..9 / 0</kbd></li>
                  <li className="flex justify-between gap-2"><span>Même caste / Sous-groupe</span><kbd className="df-kbd px-1.5 rounded text-sky-200">Ctrl+Clic / {formatKeyCode(keybinds.cycleSubgroup)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Toute l'armée</span><kbd className="df-kbd px-1.5 rounded text-amber-200">{formatKeyCode(keybinds.selectAllArmy)} ou F2</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-rose-300">
                  Ordres Tactiques & Dégagement
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Dégager du combat / Déplacer</span><kbd className="df-kbd px-1.5 rounded text-emerald-200">Clic Droit / {formatKeyCode(keybinds.moveDisengage)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Attaque-Mouvement (A-Move)</span><kbd className="df-kbd px-1.5 rounded text-rose-200">{formatKeyCode(keybinds.attackMove)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Tenir la position / Patrouille</span><kbd className="df-kbd px-1.5 rounded text-sky-200">{formatKeyCode(keybinds.holdPosition)} / {formatKeyCode(keybinds.patrol)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Enchaîner ordres / Halte</span><kbd className="df-kbd px-1.5 rounded text-cyan-200">Maj+Clic / {formatKeyCode(keybinds.stopUnits)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Mode Briser un mur</span><kbd className="df-kbd px-1.5 rounded text-amber-200">{formatKeyCode(keybinds.queenBreakWall)} + Clic G</kbd></li>
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-sky-300">
                  Construction (Reine) & Système
                </h3>
                <ul className="space-y-1.5 text-stone-300 font-mono text-[11px]">
                  <li className="flex justify-between gap-2"><span>Forager Nest / Mucus</span><kbd className="df-kbd px-1.5 rounded text-emerald-200">{formatKeyCode(keybinds.buildHarvester)} / {formatKeyCode(keybinds.buildMucus)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Caserne / Repaire / Titans</span><kbd className="df-kbd px-1.5 rounded text-rose-200">{formatKeyCode(keybinds.buildSoldierChamber)} / {formatKeyCode(keybinds.buildSpitterDen)} / {formatKeyCode(keybinds.buildTitanChamber)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>Nid Défensif / Tourelle</span><kbd className="df-kbd px-1.5 rounded text-sky-200">{formatKeyCode(keybinds.buildDefenseNest)} / {formatKeyCode(keybinds.buildTurret)}</kbd></li>
                  <li className="flex justify-between gap-2"><span>La Reine marche vers le chantier</span><kbd className="df-kbd px-1.5 rounded text-amber-200">Maj + Clic : file</kbd></li>
                  <li className="flex justify-between gap-2"><span>Pause / Retour sous-menu</span><kbd className="df-kbd px-1.5 rounded text-amber-200">F10 / Échap</kbd></li>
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
        {/* Bottom-Left: Tactical Minimap (Reine & Armée buttons at top) */}
        <Minimap
          engine={engine}
          queenHp={queenHp}
          maxQueenHp={maxQueenHp}
          gameMode={gameMode}
          playerTeam={playerTeam}
          pvpQueens={pvpQueens}
        />

        {/* Bottom-Center: Desktop 10-Slot Control Groups Bar (1..9, 0 — Windows/PC only) + 2-Column Inspector */}
        <div className="flex-1 max-w-[540px] flex flex-col gap-1.5 min-w-0">
          {!isAndroidPlatform && (
            <div
              data-testid="desktop-control-groups-bar"
              className="pointer-events-auto df-hud-panel px-1.5 py-1 grid grid-cols-10 gap-1"
              aria-label="Groupes de contrôle (1 à 0)"
            >
              {CONTROL_GROUP_SLOTS.map((slot) => {
                const count = controlGroups[slot] || 0;
                const isActive = count > 0 && Boolean(engine?.isControlGroupSelected(slot));
                return (
                  <button
                    key={slot}
                    type="button"
                    tabIndex={-1}
                    data-testid={`control-group-slot-${slot}`}
                    onClick={blurThen(() => handleControlGroupClick(slot, count))}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (count > 0) engine?.clearControlGroup(slot);
                    }}
                    className={`relative h-[30px] rounded px-1 flex flex-col items-center justify-center leading-none transition-colors cursor-pointer select-none ${
                      isActive
                        ? 'df-hud-btn df-hud-btn-gold text-amber-100 ring-1 ring-amber-300/75'
                        : count > 0
                          ? 'df-hud-btn border-amber-500/65 bg-amber-950/55 text-amber-200 hover:border-amber-400/90'
                          : 'bg-[#0b0806]/75 border border-amber-900/30 text-stone-500 hover:border-amber-700/55 hover:text-stone-300'
                    }`}
                    title={
                      count > 0
                        ? `Groupe ${slot} (${count}) · [${slot}] rappeler · x2 centrer · Shift+${slot} ajouter · Ctrl+${slot} remplacer · Clic droit vider`
                        : `Groupe ${slot} vide · Shift+${slot} ou clic pour assigner la sélection`
                    }
                  >
                    <span
                      className={`absolute top-0.5 left-1 font-mono text-[9px] font-bold tabular-nums ${
                        count > 0 ? 'text-amber-300' : 'text-stone-500'
                      }`}
                    >
                      {slot}
                    </span>
                    <span
                      className={`mt-1.5 font-mono text-[11px] font-bold tabular-nums ${
                        count > 0 ? 'text-amber-50' : 'text-stone-600'
                      }`}
                    >
                      {count > 0 ? count : '·'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div
            className="pointer-events-auto df-hud-panel flex flex-col overflow-hidden"
            data-testid="center-console"
          >
            {/* Inspector Body */}
            <div className="p-3 min-h-[128px]">
              {selectedBuilding
                ? renderBuildingCenterPanel(selectedBuilding, false)
                : renderUnitCenterPanel(false)}
            </div>
          </div>
        </div>

        {/* Bottom-Right: Forged 5x3 RTS Command Card */}
        <CommandCard
          engine={engine}
          resources={resources}
          selectedAnts={selectedAnts}
          selectedBuilding={selectedBuilding}
          upgrades={upgrades}
          queenResearchQueue={queenResearchQueue}
          commandSubmenu={commandSubmenu}
          onChangeCommandSubmenu={onChangeCommandSubmenu}
          queenEnergy={queenEnergy}
          stealthHarvesterCount={stealthHarvesterCount}
          passiveHarvesterCount={passiveHarvesterCount}
          queenType={queenType}
          queenMiningMode={queenMiningMode}
          commandCursor={commandCursor}
          supportLinkSourceId={supportLinkSourceId}
          rallyPointSourceId={rallyPointSourceId}
          rallyPlacementMode={rallyPlacementMode}
          patrolDraftCount={patrolDraftCount}
          storageDepotCount={storageDepotCount}
          harvesterCount={harvesterCount}
          harvesterBuiltCount={harvesterBuiltCount}
          keybinds={keybinds}
        />
      </footer>

      {/* =================================================================== */}
      {/* 6. MOBILE & TOUCH DOCK (< 1024px)                                    */}
      {/*    Portrait: stacked bottom dock                                     */}
      {/*    Short Landscape (max-h 540px, min-w 640px): split left/right      */}
      {/* =================================================================== */}
      <footer
        data-testid="mobile-hud-dock"
        className="flex lg:hidden flex-col gap-1.5 [@media(max-height:540px)_and_(min-width:640px)]:flex-row [@media(max-height:540px)_and_(min-width:640px)]:items-end [@media(max-height:540px)_and_(min-width:640px)]:justify-between [@media(max-height:540px)_and_(min-width:640px)]:gap-2 safe-bottom safe-left safe-right"
      >
        {/* Left Zone (Portrait: full-width top stack · Landscape: compact bottom-left corner) */}
        <div className="flex flex-col gap-1.5 items-start w-full [@media(max-height:540px)_and_(min-width:640px)]:w-auto [@media(max-height:540px)_and_(min-width:640px)]:max-w-[46vw]">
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

          {/* Touch Mode Quick Bar (>= 36px targets) */}
          <div className="pointer-events-auto df-hud-panel w-full [@media(max-height:540px)_and_(min-width:640px)]:w-auto flex items-center justify-between gap-1 p-1 font-mono text-[11px]">
            <button
              tabIndex={-1}
              onClick={blurThen(() => handleTouchModeChange('action'))}
              className={`df-hud-btn flex-1 [@media(max-height:540px)_and_(min-width:640px)]:flex-none [@media(max-height:540px)_and_(min-width:640px)]:px-2 min-h-[38px] [@media(max-height:540px)]:min-h-[34px] flex items-center justify-center gap-1 cursor-pointer font-display text-[11px] [@media(max-height:540px)]:text-[10px] font-bold tracking-wider uppercase ${
                touchMode === 'action' ? 'df-hud-btn-gold' : 'text-stone-300'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5 shrink-0" /> Ordre
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(() => handleTouchModeChange('select'))}
              className={`df-hud-btn flex-1 [@media(max-height:540px)_and_(min-width:640px)]:flex-none [@media(max-height:540px)_and_(min-width:640px)]:px-2 min-h-[38px] [@media(max-height:540px)]:min-h-[34px] flex items-center justify-center gap-1 cursor-pointer font-display text-[11px] [@media(max-height:540px)]:text-[10px] font-bold tracking-wider uppercase ${
                touchMode === 'select' ? 'df-hud-btn-sky' : 'text-stone-300'
              }`}
            >
              <BoxSelect className="w-3.5 h-3.5 shrink-0" /> Cadre
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(() => handleTouchModeChange('pan'))}
              className={`df-hud-btn flex-1 [@media(max-height:540px)_and_(min-width:640px)]:flex-none [@media(max-height:540px)_and_(min-width:640px)]:px-2 min-h-[38px] [@media(max-height:540px)]:min-h-[34px] flex items-center justify-center gap-1 cursor-pointer font-display text-[11px] [@media(max-height:540px)]:text-[10px] font-bold tracking-wider uppercase ${
                touchMode === 'pan' ? 'df-hud-btn-emerald' : 'text-stone-300'
              }`}
            >
              <Hand className="w-3.5 h-3.5 shrink-0" /> Caméra
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(handleToggleShift)}
              className={`df-hud-btn px-2.5 [@media(max-height:540px)]:px-2 min-h-[38px] [@media(max-height:540px)]:min-h-[34px] flex items-center justify-center cursor-pointer ${
                isShiftQueueActive ? 'df-hud-btn-sky' : 'text-stone-300'
              }`}
              aria-label="File d'ordres"
              title="Enchaîner les ordres (Maj)"
            >
              <ListOrdered className="w-4 h-4" />
            </button>
            <button
              tabIndex={-1}
              onClick={blurThen(() => setShowMobileMinimap((v) => !v))}
              className={`df-hud-btn px-2.5 [@media(max-height:540px)]:px-2 min-h-[38px] [@media(max-height:540px)]:min-h-[34px] flex items-center justify-center cursor-pointer ${
                showMobileMinimap ? 'df-hud-btn-gold' : 'text-stone-300'
              }`}
              aria-label="Minicarte"
              title="Afficher ou masquer la minicarte"
            >
              <MapIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Zone (Portrait: full-width bottom sheet · Landscape: compact bottom-right command drawer) */}
        <div className="pointer-events-auto df-hud-panel overflow-hidden w-full [@media(max-height:540px)_and_(min-width:640px)]:w-[328px] [@media(max-height:540px)_and_(min-width:640px)]:max-w-[49vw] [@media(max-height:540px)_and_(min-width:640px)]:shrink-0">
          <div className="df-hud-header flex items-center gap-1 p-1 text-[11px]">
            {(
              [
                ['commands', 'Ordres'],
                ['info', 'Infos'],
                ['units', 'Unités'],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                tabIndex={-1}
                onClick={blurThen(() => {
                  setMobileTab(tab);
                  setIsMobileDockCollapsed(false);
                })}
                className={`df-hud-btn flex-1 py-1.5 [@media(max-height:540px)]:py-1 font-display text-[11px] [@media(max-height:540px)]:text-[10px] font-bold tracking-wider uppercase cursor-pointer ${
                  mobileTab === tab && !isMobileDockCollapsed
                    ? 'df-hud-btn-gold'
                    : 'text-stone-300'
                }`}
              >
                {label}
              </button>
            ))}
            <button
              tabIndex={-1}
              onClick={blurThen(() => setIsMobileDockCollapsed((v) => !v))}
              className="df-hud-btn px-2.5 [@media(max-height:540px)]:px-2 py-1.5 [@media(max-height:540px)]:py-1 text-amber-200 cursor-pointer"
              aria-label="Replier le panneau"
            >
              {isMobileDockCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {!isMobileDockCollapsed && (
            <div className="p-2 [@media(max-height:540px)]:p-1.5 max-h-[240px] [@media(max-height:540px)]:max-h-[192px] overflow-y-auto">
              {mobileTab === 'commands' && (
                <CommandCard
                  engine={engine}
                  resources={resources}
                  selectedAnts={selectedAnts}
                  selectedBuilding={selectedBuilding}
                  upgrades={upgrades}
                  queenResearchQueue={queenResearchQueue}
                  commandSubmenu={commandSubmenu}
                  onChangeCommandSubmenu={onChangeCommandSubmenu}
                  queenEnergy={queenEnergy}
                  stealthHarvesterCount={stealthHarvesterCount}
                  passiveHarvesterCount={passiveHarvesterCount}
                  queenType={queenType}
                  queenMiningMode={queenMiningMode}
                  commandCursor={commandCursor}
                  supportLinkSourceId={supportLinkSourceId}
                  rallyPointSourceId={rallyPointSourceId}
                  rallyPlacementMode={rallyPlacementMode}
                  patrolDraftCount={patrolDraftCount}
                  storageDepotCount={storageDepotCount}
                  harvesterCount={harvesterCount}
                  harvesterBuiltCount={harvesterBuiltCount}
                  keybinds={keybinds}
                  compact
                />
              )}

              {mobileTab === 'info' && (
                <div>
                  {selectedBuilding
                    ? renderBuildingCenterPanel(selectedBuilding, true)
                    : renderUnitCenterPanel(true)}
                </div>
              )}

              {mobileTab === 'units' && (
                <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('worker'))}
                    className={`df-hud-btn p-2 [@media(max-height:540px)]:p-1.5 font-semibold cursor-pointer ${
                      isSingleCasteSelected('worker') ? 'df-hud-btn-emerald' : 'text-emerald-300'
                    }`}
                  >
                    Ouvr. ({workerCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('soldier'))}
                    className={`df-hud-btn p-2 [@media(max-height:540px)]:p-1.5 font-semibold cursor-pointer ${
                      isSingleCasteSelected('soldier') ? 'df-hud-btn-crimson' : 'text-rose-300'
                    }`}
                  >
                    Soldats ({soldierCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('spitter'))}
                    className={`df-hud-btn p-2 [@media(max-height:540px)]:p-1.5 font-semibold cursor-pointer ${
                      isSingleCasteSelected('spitter') ? 'df-hud-btn-emerald' : 'text-lime-300'
                    }`}
                  >
                    Crach. ({spitterCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(() => handleSelectCasteButton('titan'))}
                    className={`df-hud-btn p-2 [@media(max-height:540px)]:p-1.5 font-semibold cursor-pointer ${
                      isSingleCasteSelected('titan') ? 'df-hud-btn-amethyst' : 'text-indigo-300'
                    }`}
                  >
                    {isFireQueen ? 'Tit.Feu' : 'Titans'} ({titanCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(handleSelectArmyButton)}
                    className="df-hud-btn df-hud-btn-crimson p-2 [@media(max-height:540px)]:p-1.5 font-semibold cursor-pointer"
                  >
                    Armée ({armyCount})
                  </button>
                  <button
                    tabIndex={-1}
                    onClick={blurThen(handleSelectQueenButton)}
                    className="df-hud-btn df-hud-btn-gold p-2 [@media(max-height:540px)]:p-1.5 font-display font-bold tracking-wider uppercase cursor-pointer"
                  >
                    Reine
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
};
