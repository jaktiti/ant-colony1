/**
 * Ant Colony - Dark Fantasy 5x3 RTS Command Card Grid
 * Contextual 15-slot forged bronze & obsidian command deck:
 * - Queen Root: Row 1 (5 purple tactical orders), Row 2 Col 1 (red Briser Mur),
 *               Row 3 Col 1 (blue Construire), Row 3 Col 2 (orange Amélior.)
 * - Queen Build Submenu: 7 buildings + Retour [Échap]
 * - Queen Upgrades Submenu: 7 streamlined colony upgrades + Retour [Échap]
 * - Other Units: Row 1 (5 purple tactical orders)
 * - Buildings: Local Turret upgrades / Personal 2-level Building Regen on ALL buildings /
 *              Instant Defense Nest Slow / Production & Specialization / Destroy
 * - Hover Inspection Panel: Anchored cleanly directly above the right command card (pink zone)
 */

import React, { useEffect, useState } from 'react';
import {
  AntEntity,
  BuildingEntity,
  BuildingType,
  ColonyResources,
  QueenType,
  ResearchQueueItem,
  UpgradesState,
} from '../game/types';
import { AntColonyEngine } from '../game/engine';
import {
  BUILDING_CONFIGS,
  BUILDING_REGEN_UPGRADE_CONFIG,
  DEFENSE_GUARD_UPGRADE_CONFIG,
  DEFENSE_SLOW_UPGRADE_COST,
  MAX_RESEARCH_QUEUE,
  QUEEN_UPGRADE_CONFIGS,
  TURRET_UPGRADE_CONFIGS,
  calculateDefenseNestMaxGuards,
  canCasteBreakWall,
  getBuildingAntUpgradeCost,
  getPassiveUpgradeCost,
  getResearchDuration,
  getStealthUpgradeCost,
  getUpgradeCost,
  STORAGE_DEPOT_MAX_COUNT,
  HARVESTER_MAX_COUNT,
  HARVESTER_PRODUCTION_MAX_LEVEL,
  getHarvesterProductionMultiplier,
  getHarvesterLocalFoodCap,
  getHarvesterProductionUpgradeCost,
  getHarvesterProductionUpgradeDuration,
  STORAGE_WORKER_UPGRADE_COSTS,
  STORAGE_MAX_TIER,
  STORAGE_TIER_WAVE_UPKEEP,
  getBuildingDynamicCost,
  getStorageWorkerUpgradeCost,
  calculateStorageDepotMaxWorkers,
  getStorageTierUpgradeCost,
  calculateStorageDepotCapacity,
  SUPPORT_MAX_MITIGATION_LEVEL,
  SUPPORT_LINK_UPGRADE_COSTS,
  getSupportMitigationUpgradeCost,
  calculateSupportMitigationRatio,
  getSupportLinkUpgradeCost,
  calculateSupportMaxLinks,
  HEAVY_SPITTER_MORPH_COST,
  HEAVY_SPITTER_MORPH_DURATION,
} from '../game/rules';
import {
  DEFAULT_KEYBINDS,
  KeybindMap,
  formatCompactKeyCode,
  formatKeyCode,
} from '../game/settings';
import { renderUpgradeIcon } from './ResearchQueuePanel';
import {
  ArrowLeft,
  Bug,
  Crosshair,
  Crown,
  Dna,
  Droplets,
  EyeOff,
  Flag,
  Flame,
  Hammer,
  HeartPulse,
  Link2,
  Navigation,
  OctagonX,
  Package,
  Pickaxe,
  Repeat,
  Shield,
  Sparkles,
  Sprout,
  Swords,
  Trash2,
  Users,
  X,
} from 'lucide-react';

export type CommandSubmenu = 'root' | 'build' | 'upgrades';

interface CommandCardProps {
  engine: AntColonyEngine | null;
  resources: ColonyResources;
  selectedAnts: AntEntity[];
  selectedBuilding: BuildingEntity | null;
  upgrades: UpgradesState;
  queenResearchQueue: ResearchQueueItem[];
  commandSubmenu: CommandSubmenu;
  onChangeCommandSubmenu: (submenu: CommandSubmenu) => void;
  queenEnergy: number;
  stealthHarvesterCount: number;
  passiveHarvesterCount: number;
  queenType: QueenType;
  queenMiningMode?: boolean;
  commandCursor: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null;
  supportLinkSourceId?: string | null;
  rallyPointSourceId?: string | null;
  rallyPlacementMode?: 'rally' | 'patrol' | null;
  patrolDraftCount?: number;
  storageDepotCount?: number;
  harvesterCount?: number;
  harvesterBuiltCount?: number;
  keybinds?: KeybindMap;
  compact?: boolean;
}

interface CommandSlotSpec {
  id: string;
  label: string;
  sublabel?: string;
  topRight?: string;
  hotkey?: string;
  icon: React.ReactNode;
  variant: 'purple' | 'red' | 'blue' | 'orange' | 'emerald' | 'neutral';
  active?: boolean;
  locked?: boolean;
  disabled?: boolean;
  title: string;
  tooltipTitle?: string;
  tooltipMeta?: string;
  tooltipDesc?: string;
  tooltipStatus?: { text: string; tone: 'warn' | 'info' | 'max' };
  onClick: () => void;
}

const VARIANT_CLASSES: Record<CommandSlotSpec['variant'], string> = {
  purple: 'df-cmd-slot-purple',
  red: 'df-cmd-slot-red',
  blue: 'df-cmd-slot-blue',
  orange: 'df-cmd-slot-orange',
  emerald: 'df-cmd-slot-emerald',
  neutral: '',
};

export const CommandCard: React.FC<CommandCardProps> = ({
  engine,
  resources,
  selectedAnts,
  selectedBuilding,
  upgrades,
  queenResearchQueue,
  commandSubmenu,
  onChangeCommandSubmenu,
  queenEnergy,
  stealthHarvesterCount,
  passiveHarvesterCount,
  queenType,
  queenMiningMode = true,
  commandCursor,
  supportLinkSourceId = null,
  rallyPointSourceId = null,
  rallyPlacementMode = null,
  patrolDraftCount = 0,
  storageDepotCount = 0,
  harvesterCount = 0,
  harvesterBuiltCount = 0,
  keybinds = DEFAULT_KEYBINDS,
  compact = false,
}) => {
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);

  // Clear hovered inspection card when context changes
  useEffect(() => {
    setHoveredSlotId(null);
  }, [commandSubmenu, selectedBuilding?.id, selectedAnts.length]);

  const isFireQueen = queenType === 'fire';
  const hasQueenSelected = !selectedBuilding && selectedAnts.some((a) => a.caste === 'queen');
  const hasWallBreakerSelected = !selectedBuilding && selectedAnts.some((a) => canCasteBreakWall(a.caste));
  const hasAnyUnitSelected = !selectedBuilding && selectedAnts.length > 0;
  const canQueenBreak = queenEnergy >= 20;

  const toggleBuild = (type: BuildingType) => {
    if (!engine) return;
    engine.setBuildMode(engine.buildMode === type ? null : type);
  };

  // Build the 15-slot array (5 cols x 3 rows)
  const slots: Array<CommandSlotSpec | null> = Array(15).fill(null);

  // Helper to populate Row 1 (indices 0..4) with the 5 purple tactical movement/combat orders
  const fillTacticalOrdersRow = () => {
    const kAtk = formatKeyCode(keybinds.attackMove);
    const kMov = formatKeyCode(keybinds.moveDisengage);
    const kHold = formatKeyCode(keybinds.holdPosition);
    const kPat = formatKeyCode(keybinds.patrol);
    const kStop = formatKeyCode(keybinds.stopUnits);

    slots[0] = {
      id: 'order-attack-move',
      label: 'Att.-Mouv.',
      hotkey: formatCompactKeyCode(keybinds.attackMove),
      icon: <Crosshair className="w-4 h-4 text-rose-300" />,
      variant: 'purple',
      active: commandCursor === 'attack_move',
      title: `Attaque-Mouvement [${kAtk}]`,
      tooltipTitle: 'Attaque-Mouvement',
      tooltipMeta: `Raccourci [${kAtk}]`,
      tooltipDesc: 'Avance vers le point ciblé et engage automatiquement tout ennemi rencontré en route.',
      onClick: () => engine?.setCommandCursor(commandCursor === 'attack_move' ? null : 'attack_move'),
    };
    slots[1] = {
      id: 'order-move',
      label: 'Dégager',
      hotkey: formatCompactKeyCode(keybinds.moveDisengage),
      icon: <Navigation className="w-4 h-4 text-emerald-300" />,
      variant: 'purple',
      active: commandCursor === 'move',
      title: `Déplacement strict / Dégager [${kMov}]`,
      tooltipTitle: 'Déplacement Strict / Dégager',
      tooltipMeta: `Raccourci [${kMov}]`,
      tooltipDesc: 'Rompt immédiatement le combat et déplace les unités sélectionnées sans riposter.',
      onClick: () => engine?.setCommandCursor(commandCursor === 'move' ? null : 'move'),
    };
    slots[2] = {
      id: 'order-hold',
      label: 'Tenir',
      hotkey: formatCompactKeyCode(keybinds.holdPosition),
      icon: <Shield className="w-4 h-4 text-amber-300" />,
      variant: 'purple',
      active: selectedAnts.some((a) => a.commandMode === 'hold'),
      title: `Tenir la position [${kHold}]`,
      tooltipTitle: 'Tenir la Position',
      tooltipMeta: `Raccourci [${kHold}]`,
      tooltipDesc: 'Maintient la position actuelle : les unités attaquent à portée sans jamais poursuivre.',
      onClick: () => engine?.holdPositionSelectedUnits(),
    };
    slots[3] = {
      id: 'order-patrol',
      label: 'Patr.',
      hotkey: formatCompactKeyCode(keybinds.patrol),
      icon: <Repeat className="w-4 h-4 text-sky-300" />,
      variant: 'purple',
      active: commandCursor === 'patrol',
      title: `Patrouille [${kPat}]`,
      tooltipTitle: 'Patrouille Tactique',
      tooltipMeta: `Raccourci [${kPat}]`,
      tooltipDesc: 'Effectue un aller-retour continu jusqu’au point ciblé avec engagement automatique.',
      onClick: () => engine?.setCommandCursor(commandCursor === 'patrol' ? null : 'patrol'),
    };
    slots[4] = {
      id: 'order-stop',
      label: 'Halte',
      hotkey: formatCompactKeyCode(keybinds.stopUnits),
      icon: <OctagonX className="w-4 h-4 text-stone-200" />,
      variant: 'purple',
      title: `Halte [${kStop}]`,
      tooltipTitle: 'Halte Immédiate',
      tooltipMeta: `Raccourci [${kStop}]`,
      tooltipDesc: 'Stoppe instantanément les unités sélectionnées et vide leur file d’ordres.',
      onClick: () => engine?.stopSelectedUnits(),
    };
  };

  let headerTitle = 'Commandes';
  let headerHint: string | null = null;

  if (selectedBuilding) {
    const b = selectedBuilding;
    headerTitle = b.name.replace(/\s*\([^)]*\)/g, '');
    const localQueue = b.researchQueue || [];

    if (b.type === 'turret') {
      const queueFull = localQueue.length >= MAX_RESEARCH_QUEUE;
      TURRET_UPGRADE_CONFIGS.forEach((cfg, idx) => {
        const currentLvl = (b[cfg.id] as number) || 0;
        const isMax = currentLvl >= cfg.maxLevel;
        const queuedIdx = localQueue.findIndex((r) => r.upgradeId === cfg.id);
        const isInQueue = queuedIdx !== -1;
        const cost = getUpgradeCost(cfg, currentLvl).food;
        const duration = getResearchDuration(currentLvl + 1);
        const disabled = isMax || isInQueue || queueFull || resources.food < cost;

        let tooltipStatus: CommandSlotSpec['tooltipStatus'];
        if (isMax) {
          tooltipStatus = { text: 'Niveau maximum atteint sur cette tourelle', tone: 'max' };
        } else if (isInQueue) {
          tooltipStatus = {
            text: queuedIdx === 0 ? 'Recherche en cours sur cette tourelle' : 'Déjà dans la file de cette tourelle',
            tone: 'info',
          };
        } else if (queueFull) {
          tooltipStatus = { text: 'File de recherche pleine (3/3)', tone: 'warn' };
        } else if (resources.food < cost) {
          tooltipStatus = {
            text: `Nourriture insuffisante (${Math.floor(resources.food)}/${cost} N)`,
            tone: 'warn',
          };
        }

        slots[idx] = {
          id: `turret-upg-${cfg.id}`,
          label: cfg.shortName,
          topRight: `${currentLvl}/${cfg.maxLevel}`,
          sublabel: isInQueue
            ? queuedIdx === 0
              ? 'EN COURS'
              : 'EN FILE'
            : isMax
              ? 'MAX'
              : `${cost}N·${duration}s`,
          icon: renderUpgradeIcon(cfg.id, 'w-4 h-4 text-sky-200'),
          variant: 'blue',
          locked: isInQueue || isMax,
          disabled,
          title: `${cfg.name} (${currentLvl}/${cfg.maxLevel}) — ${cfg.description}`,
          tooltipTitle: cfg.name,
          tooltipMeta: isMax ? 'Niveau maximum' : `${cost} N · ${duration}s · Personnel`,
          tooltipDesc: cfg.description,
          tooltipStatus,
          onClick: () => engine?.queueTurretUpgrade(b.id, cfg.id),
        };
      });
      headerHint = localQueue.length > 0 ? 'Tir suspendu' : 'Amélior. locales';
    } else {
      if (b.type === 'defense_nest') {
        const isActive = b.hasSlowUpgrade;
        slots[0] = {
          id: 'defense-slow',
          label: 'Bave',
          sublabel: isActive ? 'ACTIF' : `${DEFENSE_SLOW_UPGRADE_COST} N`,
          icon: <Droplets className="w-4 h-4 text-purple-200" />,
          variant: 'purple',
          locked: isActive,
          disabled: isActive || resources.food < DEFENSE_SLOW_UPGRADE_COST,
          title: 'Bave ralentissante locale',
          tooltipTitle: 'Bave Ralentissante',
          tooltipMeta: isActive ? 'Actif sur ce nid' : `${DEFENSE_SLOW_UPGRADE_COST} N · Instantané · Personnel`,
          tooltipDesc:
            'Ralentit fortement les ennemis à proximité de CE Nid Défensif uniquement. Activation instantanée.',
          tooltipStatus: isActive
            ? { text: 'Déjà active sur ce Nid Défensif', tone: 'max' }
            : resources.food < DEFENSE_SLOW_UPGRADE_COST
              ? {
                  text: `Nourriture insuffisante (${Math.floor(resources.food)}/${DEFENSE_SLOW_UPGRADE_COST} N)`,
                  tone: 'warn',
                }
              : undefined,
          onClick: () => engine?.upgradeDefenseNestSlow(b.id),
        };

        // Slot 1: Personal 3-level Defense Nest Guard Capacity (2 base -> 5 max, timed research)
        const guardCfg = DEFENSE_GUARD_UPGRADE_CONFIG;
        const guardLvl = b.defenseGuardLevel || 0;
        const isGuardMax = guardLvl >= guardCfg.maxLevel;
        const guardQueuedIdx = localQueue.findIndex((r) => r.upgradeId === 'defenseGuardLevel');
        const isGuardInQueue = guardQueuedIdx !== -1;
        const guardQueueFull = localQueue.length >= MAX_RESEARCH_QUEUE;
        const guardCost = getUpgradeCost(guardCfg, guardLvl).food;
        const guardDuration = getResearchDuration(guardLvl + 1);
        const currentMaxGuards = calculateDefenseNestMaxGuards(b);
        const guardDisabled = isGuardMax || isGuardInQueue || guardQueueFull || resources.food < guardCost;

        let guardStatus: CommandSlotSpec['tooltipStatus'];
        if (isGuardMax) {
          guardStatus = { text: 'Garnison maximale atteinte (5/5 gardes · régénération auto)', tone: 'max' };
        } else if (isGuardInQueue) {
          guardStatus = {
            text:
              guardQueuedIdx === 0
                ? 'Recherche en cours sur ce Nid Défensif'
                : 'Déjà dans la file de ce Nid Défensif',
            tone: 'info',
          };
        } else if (guardQueueFull) {
          guardStatus = { text: 'File de recherche pleine (3/3)', tone: 'warn' };
        } else if (resources.food < guardCost) {
          guardStatus = {
            text: `Nourriture insuffisante (${Math.floor(resources.food)}/${guardCost} N)`,
            tone: 'warn',
          };
        }

        slots[1] = {
          id: 'defense-guards',
          label: guardCfg.shortName,
          topRight: `${guardLvl}/${guardCfg.maxLevel}`,
          sublabel: isGuardInQueue
            ? guardQueuedIdx === 0
              ? 'EN COURS'
              : 'EN FILE'
            : isGuardMax
              ? 'MAX (5)'
              : `${guardCost}N·${guardDuration}s`,
          icon: <Shield className="w-4 h-4 text-amber-200" />,
          variant: 'orange',
          locked: isGuardInQueue || isGuardMax,
          disabled: guardDisabled,
          title: `${guardCfg.name} (${guardLvl}/${guardCfg.maxLevel}) — ${guardCfg.description}`,
          tooltipTitle: guardCfg.name,
          tooltipMeta: isGuardMax
            ? `Garnison max : ${currentMaxGuards} gardes · Personnel`
            : `${guardCost} N · ${guardDuration}s · ${currentMaxGuards} → ${currentMaxGuards + 1} gardes · Personnel`,
          tooltipDesc: guardCfg.description,
          tooltipStatus: guardStatus,
          onClick: () => engine?.queueDefenseNestGuardUpgrade(b.id),
        };

        headerHint = localQueue.length > 0 ? 'Amélior. en cours' : `Gardes max : ${currentMaxGuards}`;
      } else if (b.type === 'harvester') {
        const stealthCost = getStealthUpgradeCost(stealthHarvesterCount);
        const passiveCost = getPassiveUpgradeCost(passiveHarvesterCount);
        const batchSiphon = engine?.getBatchSiphonSummary() ?? { count: 0, totalCost: 0 };

        if (b.specialization !== 'passive_siphon') {
          slots[0] = {
            id: 'harv-select',
            label: 'Ouvrier',
            icon: <Bug className="w-4 h-4 text-emerald-200" />,
            variant: 'emerald',
            title: 'Sélectionner l’ouvrière dédiée à ce Forager Nest',
            tooltipTitle: 'Sélectionner l’Ouvrière',
            tooltipMeta: 'Forager Nest',
            tooltipDesc: 'Sélectionne et centre la caméra sur l’ouvrière assignée à ce bâtiment.',
            onClick: () => engine?.selectBuildingUnits(b.id),
          };
        }
        if (!b.specialization || b.specialization === 'none') {
          slots[1] = {
            id: 'harv-stealth',
            label: 'Furtif',
            sublabel: `${stealthCost} N`,
            icon: <EyeOff className="w-4 h-4 text-sky-200" />,
            variant: 'blue',
            disabled: resources.food < stealthCost,
            title: `Ouvrier souterrain furtif (${stealthCost} N)`,
            tooltipTitle: 'Spécialisation : Ouvrier Furtif',
            tooltipMeta: `${stealthCost} N · Choix définitif`,
            tooltipDesc:
              'Camoufle définitivement l’ouvrière sous terre sans collision avec les ennemis pendant la récolte.',
            tooltipStatus:
              resources.food < stealthCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${stealthCost} N)`, tone: 'warn' }
                : undefined,
            onClick: () => engine?.specializeHarvester(b.id, 'stealth_worker'),
          };
          slots[2] = {
            id: 'harv-siphon',
            label: 'Siphon',
            sublabel: `${passiveCost} N`,
            icon: <Sparkles className="w-4 h-4 text-purple-200" />,
            variant: 'purple',
            disabled: resources.food < passiveCost,
            title: `Siphon passif (${passiveCost} N)`,
            tooltipTitle: 'Spécialisation : Siphon Passif',
            tooltipMeta: `${passiveCost} N · Choix définitif`,
            tooltipDesc:
              'Retire l’ouvrière et transforme ce nid en siphon autonome générant +2 Nourriture toutes les 4s.',
            tooltipStatus:
              resources.food < passiveCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${passiveCost} N)`, tone: 'warn' }
                : undefined,
            onClick: () => engine?.specializeHarvester(b.id, 'passive_siphon'),
          };
        }
        if (batchSiphon.count >= 2) {
          slots[3] = {
            id: 'harv-batch-siphon',
            label: `Siphon ×${batchSiphon.count}`,
            sublabel: `${batchSiphon.totalCost} N`,
            icon: <Sparkles className="w-4 h-4 text-fuchsia-200" />,
            variant: 'purple',
            disabled: resources.food < passiveCost,
            title: `Convertir ${batchSiphon.count} Forager Nests en Siphon`,
            tooltipTitle: `Conversion Siphon Globale (×${batchSiphon.count})`,
            tooltipMeta: `${batchSiphon.totalCost} N total`,
            tooltipDesc: `Convertit en un clic vos ${batchSiphon.count} Forager Nests standards en Siphons passifs.`,
            onClick: () => engine?.specializeAllHarvestersToSiphon(),
          };
        }

        // Personal Production Multiplier Upgrade (x2 at 1500 N, x4 at 3500 N — requires 20/20 built Forager Nests!)
        const prodLvl = b.harvesterProductionLevel || 0;
        const queuedProdCount = (b.researchQueue || []).filter(
          (q) => q.upgradeId === 'harvesterProductionLevel'
        ).length;
        const effectiveProdLvl = prodLvl + queuedProdCount;
        const prodMaxed = effectiveProdLvl >= HARVESTER_PRODUCTION_MAX_LEVEL;
        const nextProdMult = getHarvesterProductionMultiplier(Math.min(HARVESTER_PRODUCTION_MAX_LEVEL, effectiveProdLvl + 1));
        const currProdMult = getHarvesterProductionMultiplier(prodLvl);
        const nextProdCost = getHarvesterProductionUpgradeCost(effectiveProdLvl);
        const nextProdDur = getHarvesterProductionUpgradeDuration(effectiveProdLvl + 1);
        const nextBufCap = getHarvesterLocalFoodCap(Math.min(HARVESTER_PRODUCTION_MAX_LEVEL, effectiveProdLvl + 1));
        const hasAll20Nests = harvesterBuiltCount >= HARVESTER_MAX_COUNT;
        const harvQueueFull = (b.researchQueue?.length ?? 0) >= MAX_RESEARCH_QUEUE;

        slots[5] = {
          id: 'harv-prod-upgrade',
          label: prodMaxed ? `Prod. ×${currProdMult}` : `Prod. ×${nextProdMult}`,
          topRight: `${prodLvl}/${HARVESTER_PRODUCTION_MAX_LEVEL}`,
          sublabel: prodMaxed
            ? 'MAX ×4'
            : !hasAll20Nests
              ? `${harvesterBuiltCount}/${HARVESTER_MAX_COUNT}`
              : `${nextProdCost} N`,
          icon: <Sprout className="w-4 h-4 text-emerald-200" />,
          variant: 'emerald',
          locked: prodMaxed || !hasAll20Nests,
          disabled: prodMaxed || !hasAll20Nests || queuedProdCount > 0 || harvQueueFull || resources.food < nextProdCost,
          title: prodMaxed
            ? 'Production personnelle au maximum (×4)'
            : `Améliorer la production de ce nid à ×${nextProdMult} (${nextProdCost} N)`,
          tooltipTitle: prodMaxed
            ? `Production Personnelle ×${currProdMult} (MAX)`
            : `Amélioration Production ×${nextProdMult}`,
          tooltipMeta: prodMaxed
            ? `Palier max (${HARVESTER_PRODUCTION_MAX_LEVEL}/${HARVESTER_PRODUCTION_MAX_LEVEL}) · Tampon ${getHarvesterLocalFoodCap(prodLvl)} N`
            : `${nextProdCost} N · ${nextProdDur}s · Tampon ${nextBufCap} N · Requiert ${HARVESTER_MAX_COUNT}/${HARVESTER_MAX_COUNT} nids`,
          tooltipDesc:
            'Amélioration personnelle à ce Forager Nest : double sa production (ouvrière rattachée et Siphon Passif) ainsi que son stock tampon local (120 → 240 → 480 N). Débloquée uniquement lorsque vos 20 Nids Fourrageurs sont construits.',
          tooltipStatus: prodMaxed
            ? { text: 'Production personnelle maximale atteinte (×4)', tone: 'max' }
            : !hasAll20Nests
              ? {
                  text: `Verrouillé : posez ${HARVESTER_MAX_COUNT} Forager Nests actifs (${harvesterBuiltCount}/${HARVESTER_MAX_COUNT})`,
                  tone: 'warn',
                }
              : harvQueueFull
                ? { text: 'File de recherche pleine (3/3)', tone: 'warn' }
                : resources.food < nextProdCost
                  ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${nextProdCost} N)`, tone: 'warn' }
                  : queuedProdCount > 0
                    ? { text: `${queuedProdCount} amélioration(s) en file sur ce nid`, tone: 'info' }
                    : undefined,
          onClick: () => engine?.queueHarvesterProductionUpgrade(b.id),
        };
      } else if (b.type === 'soldier_chamber' || b.type === 'spitter_den') {
        const purchased = b.purchasedUnitCount || 0;
        const nextAntCost = getBuildingAntUpgradeCost(purchased);
        const unitTotal = purchased + 1;
        const isSoldier = b.type === 'soldier_chamber';
        slots[0] = {
          id: 'barracks-select',
          label: 'Escouade',
          topRight: `${unitTotal}`,
          icon: isSoldier ? (
            <Swords className="w-4 h-4 text-rose-200" />
          ) : (
            <Droplets className="w-4 h-4 text-lime-200" />
          ),
          variant: isSoldier ? 'red' : 'emerald',
          title: `Sélectionner les ${unitTotal} unités assignées à ce bâtiment`,
          tooltipTitle: `Escouade du Bâtiment (${unitTotal})`,
          tooltipMeta: isSoldier ? 'Caserne de Soldats' : 'Repaire de Cracheurs',
          tooltipDesc: `Sélectionne et centre sur les ${unitTotal} unités rattachées à ce bâtiment.`,
          onClick: () => engine?.selectBuildingUnits(b.id),
        };
        slots[1] = {
          id: 'barracks-add-unit',
          label: isSoldier ? '+1 Soldat' : '+1 Crach.',
          topRight: `${unitTotal}/11`,
          sublabel: purchased >= 10 ? 'MAX' : `${nextAntCost} N`,
          icon: isSoldier ? (
            <Swords className="w-4 h-4 text-amber-200" />
          ) : (
            <Droplets className="w-4 h-4 text-amber-200" />
          ),
          variant: 'orange',
          locked: purchased >= 10,
          disabled:
            purchased >= 10 ||
            resources.food < nextAntCost ||
            resources.population >= resources.maxPopulation,
          title: `Ajouter +1 ${isSoldier ? 'Soldat' : 'Cracheuse'}`,
          tooltipTitle: `Capacité : +1 ${isSoldier ? 'Soldat' : 'Cracheuse'}`,
          tooltipMeta: purchased >= 10 ? 'Capacité max (11/11)' : `${nextAntCost} N · Permanent`,
          tooltipDesc: `Ajoute définitivement +1 ${isSoldier ? 'Soldat' : 'Cracheuse'} à la garnison de ce bâtiment (réapparition auto).`,
          tooltipStatus:
            purchased >= 10
              ? { text: 'Capacité maximale atteinte (11/11)', tone: 'max' }
              : resources.population >= resources.maxPopulation
                ? { text: 'Population maximale atteinte', tone: 'warn' }
                : resources.food < nextAntCost
                  ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${nextAntCost} N)`, tone: 'warn' }
                  : undefined,
          onClick: () => engine?.upgradeBuildingAntCapacity(b.id),
        };
        const isPlacingClassicRally = rallyPointSourceId === b.id && rallyPlacementMode === 'rally';
        const isPlacingPatrol = rallyPointSourceId === b.id && rallyPlacementMode === 'patrol';
        const patrolCount = b.patrolRallyPoints?.length || 0;
        slots[2] = {
          id: 'building-rally-point',
          label: isPlacingClassicRally ? 'Annuler' : 'Rallier',
          sublabel: isPlacingClassicRally ? 'CARTE' : b.rallyPoint ? 'ACTIF' : 'POINT',
          icon: <Flag className="w-4 h-4 text-amber-200" />,
          variant: 'orange',
          active: isPlacingClassicRally || Boolean(b.rallyPoint),
          title: 'Point de ralliement classique (ou Clic Droit sur PC)',
          tooltipTitle: 'Point de Ralliement Classique',
          tooltipMeta: b.rallyPoint ? 'Ralliement actif · Clic Droit pour déplacer' : 'Rassemblement simple (1 point)',
          tooltipDesc:
            'Les nouvelles unités rejoignent ce point en attaquant sur le trajet puis gardent la position (sans patrouiller).',
          onClick: () => engine?.enterRallyPointMode(b.id, 'rally'),
        };
        slots[3] = {
          id: 'building-patrol-rally',
          label: isPlacingPatrol ? (patrolDraftCount >= 2 ? 'Terminer' : 'Annuler') : 'Patr.',
          topRight: patrolCount >= 2 ? `${patrolCount} pts` : undefined,
          sublabel: isPlacingPatrol
            ? patrolDraftCount === 0
              ? 'PT A/B'
              : patrolDraftCount === 1
                ? 'PT B'
                : `${patrolDraftCount} PTS`
            : patrolCount >= 2
              ? `A→${String.fromCharCode(64 + patrolCount)}`
              : 'A→B',
          icon: <Repeat className="w-4 h-4 text-sky-200" />,
          variant: 'blue',
          active: isPlacingPatrol || patrolCount >= 2,
          title: 'Définir une route de patrouille multi-points (min. 2 points : A → B → C → D)',
          tooltipTitle: 'Patrouille Multi-Points (A → B → C → D)',
          tooltipMeta:
            patrolCount >= 2
              ? `Circuit actif : ${patrolCount} points (A → ${String.fromCharCode(64 + patrolCount)})`
              : '2 points minimum requis (le point A seul ne suffit pas)',
          tooltipDesc:
            'Posez au moins 2 points (A, B, puis C, D...) sur la carte : les unités produites patrouilleront en boucle entre ces points.',
          onClick: () => engine?.enterRallyPointMode(b.id, 'patrol'),
        };
        if (b.rallyPoint || patrolCount >= 2) {
          slots[4] = {
            id: 'building-clear-rally',
            label: 'Retirer',
            sublabel: patrolCount >= 2 ? 'PATR.' : 'RALL.',
            icon: <X className="w-4 h-4 text-stone-200" />,
            variant: 'neutral',
            title: 'Retirer le point de ralliement ou la route de patrouille',
            tooltipTitle: 'Retirer Ralliement / Patrouille',
            tooltipMeta: 'Garde locale par défaut',
            tooltipDesc: 'Supprime le ralliement et la patrouille : les prochaines unités resteront autour du bâtiment.',
            onClick: () => engine?.clearBuildingRallyPoint(b.id),
          };
        }
      } else if (b.type === 'titan_chamber') {
        slots[0] = {
          id: 'titan-select',
          label: 'Titans',
          icon: isFireQueen ? (
            <Flame className="w-4 h-4 text-orange-200" />
          ) : (
            <Crown className="w-4 h-4 text-indigo-200" />
          ),
          variant: 'purple',
          title: 'Sélectionner les Titans de cette chambre',
          tooltipTitle: 'Sélectionner les Titans',
          tooltipMeta: 'Chambre des Titans',
          tooltipDesc: 'Sélectionne et centre la caméra sur les Titans issus de cette chambre.',
          onClick: () => engine?.selectBuildingUnits(b.id),
        };
        slots[1] = {
          id: 'titan-buy',
          label: isFireQueen ? 'Titan Feu' : 'Forger',
          sublabel: b.isProducingTitan ? 'ÉCLOSION' : '200 N',
          icon: isFireQueen ? (
            <Flame className="w-4 h-4 text-amber-200" />
          ) : (
            <Crown className="w-4 h-4 text-amber-200" />
          ),
          variant: isFireQueen ? 'red' : 'orange',
          locked: Boolean(b.isProducingTitan),
          disabled:
            Boolean(b.isProducingTitan) ||
            resources.food < 200 ||
            resources.population >= resources.maxPopulation,
          title: `Forger un ${isFireQueen ? 'Titan Cracheur' : 'Titan'}`,
          tooltipTitle: isFireQueen ? 'Forger un Titan Cracheur' : 'Forger un Garde Titan',
          tooltipMeta: '200 N · 15s d’éclosion',
          tooltipDesc: isFireQueen
            ? 'Colosse pyroclastique à distance lançant des météores de feu à dégâts de zone.'
            : 'Colosse blindé de mêlée brisant l’armure ennemie avec une attaque de zone.',
          tooltipStatus: b.isProducingTitan
            ? { text: 'Éclosion déjà en cours', tone: 'info' }
            : resources.population >= resources.maxPopulation
              ? { text: 'Population maximale atteinte', tone: 'warn' }
              : resources.food < 200
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/200 N)`, tone: 'warn' }
                : undefined,
          onClick: () => engine?.buyTitan(b.id),
        };
        const isPlacingClassicRally = rallyPointSourceId === b.id && rallyPlacementMode === 'rally';
        const isPlacingPatrol = rallyPointSourceId === b.id && rallyPlacementMode === 'patrol';
        const patrolCount = b.patrolRallyPoints?.length || 0;
        slots[2] = {
          id: 'building-rally-point',
          label: isPlacingClassicRally ? 'Annuler' : 'Rallier',
          sublabel: isPlacingClassicRally ? 'CARTE' : b.rallyPoint ? 'ACTIF' : 'POINT',
          icon: <Flag className="w-4 h-4 text-amber-200" />,
          variant: 'orange',
          active: isPlacingClassicRally || Boolean(b.rallyPoint),
          title: 'Point de ralliement classique (ou Clic Droit sur PC)',
          tooltipTitle: 'Point de Ralliement Classique',
          tooltipMeta: b.rallyPoint ? 'Ralliement actif · Clic Droit pour déplacer' : 'Rassemblement simple (1 point)',
          tooltipDesc:
            'Les Titans éclos rejoignent ce point en attaquant sur le trajet puis gardent la position (sans patrouiller).',
          onClick: () => engine?.enterRallyPointMode(b.id, 'rally'),
        };
        slots[3] = {
          id: 'building-patrol-rally',
          label: isPlacingPatrol ? (patrolDraftCount >= 2 ? 'Terminer' : 'Annuler') : 'Patr.',
          topRight: patrolCount >= 2 ? `${patrolCount} pts` : undefined,
          sublabel: isPlacingPatrol
            ? patrolDraftCount === 0
              ? 'PT A/B'
              : patrolDraftCount === 1
                ? 'PT B'
                : `${patrolDraftCount} PTS`
            : patrolCount >= 2
              ? `A→${String.fromCharCode(64 + patrolCount)}`
              : 'A→B',
          icon: <Repeat className="w-4 h-4 text-sky-200" />,
          variant: 'blue',
          active: isPlacingPatrol || patrolCount >= 2,
          title: 'Définir une route de patrouille multi-points (min. 2 points : A → B → C → D)',
          tooltipTitle: 'Patrouille Multi-Points (A → B → C → D)',
          tooltipMeta:
            patrolCount >= 2
              ? `Circuit actif : ${patrolCount} points (A → ${String.fromCharCode(64 + patrolCount)})`
              : '2 points minimum requis (le point A seul ne suffit pas)',
          tooltipDesc:
            'Posez au moins 2 points (A, B, puis C, D...) sur la carte : les Titans éclos patrouilleront en boucle entre ces points.',
          onClick: () => engine?.enterRallyPointMode(b.id, 'patrol'),
        };
        if (b.rallyPoint || patrolCount >= 2) {
          slots[4] = {
            id: 'building-clear-rally',
            label: 'Retirer',
            sublabel: patrolCount >= 2 ? 'PATR.' : 'RALL.',
            icon: <X className="w-4 h-4 text-stone-200" />,
            variant: 'neutral',
            title: 'Retirer le point de ralliement ou la route de patrouille',
            tooltipTitle: 'Retirer Ralliement / Patrouille',
            tooltipMeta: 'Garde locale par défaut',
            tooltipDesc: 'Supprime le ralliement et la patrouille : les prochains Titans resteront autour de la chambre.',
            onClick: () => engine?.clearBuildingRallyPoint(b.id),
          };
        }
      } else if (b.type === 'storage_depot') {
        const queueFull = localQueue.length >= MAX_RESEARCH_QUEUE;
        const workerLvl = b.storageWorkerLevel || 0;
        const workerQueued = localQueue.filter((q) => q.upgradeId === 'storageWorkerLevel').length;
        const workerEffectiveLvl = workerLvl + workerQueued;
        const isWorkerMax = workerEffectiveLvl >= STORAGE_WORKER_UPGRADE_COSTS.length;
        const workerCost = getStorageWorkerUpgradeCost(workerEffectiveLvl);
        const workerDur = getResearchDuration(workerEffectiveLvl + 1);
        const maxWorkers = calculateStorageDepotMaxWorkers(b);

        slots[0] = {
          id: 'storage-add-worker',
          label: '+1 Porteur',
          topRight: `${maxWorkers}/4`,
          sublabel: isWorkerMax ? 'MAX' : `${workerCost}N·${workerDur}s`,
          icon: <Users className="w-4 h-4 text-amber-200" />,
          variant: 'orange',
          locked: isWorkerMax,
          disabled: isWorkerMax || queueFull || resources.food < workerCost,
          title: 'Recruter un ouvrier porteur supplémentaire (200 N puis 500 N)',
          tooltipTitle: 'Ouvrier Porteur Supplémentaire',
          tooltipMeta: isWorkerMax
            ? 'Maximum atteint (4/4 porteurs)'
            : `${workerCost} N · ${workerDur}s · ${2 + workerEffectiveLvl} → ${3 + workerEffectiveLvl} porteurs`,
          tooltipDesc:
            'Ajoute un ouvrier porteur dédié à CE Grenier qui collecte plus vite la nourriture des Forager Nests.',
          tooltipStatus: isWorkerMax
            ? { text: 'Équipe maximale (4/4 porteurs)', tone: 'max' }
            : queueFull
              ? { text: 'File de recherche pleine (3/3)', tone: 'warn' }
              : resources.food < workerCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${workerCost} N)`, tone: 'warn' }
                : undefined,
          onClick: () => engine?.queueStorageWorkerUpgrade(b.id),
        };

        const tierLvl = b.storageTierLevel || 0;
        const tierQueued = localQueue.filter((q) => q.upgradeId === 'storageTierLevel').length;
        const tierEffectiveLvl = tierLvl + tierQueued;
        const isTierMax = tierEffectiveLvl >= STORAGE_MAX_TIER;
        const nextTier = tierEffectiveLvl + 1;
        const tierCost = getStorageTierUpgradeCost(tierEffectiveLvl);
        const tierDur = getResearchDuration(Math.min(4, nextTier));
        const nextUpkeep = STORAGE_TIER_WAVE_UPKEEP[nextTier] || 0;

        slots[1] = {
          id: 'storage-upgrade-tier',
          label: '+2000 Stock',
          topRight: `P${tierLvl}/7`,
          sublabel: isTierMax ? 'MAX' : `${tierCost}N`,
          icon: <Package className="w-4 h-4 text-amber-300" />,
          variant: 'blue',
          locked: isTierMax,
          disabled: isTierMax || queueFull || resources.food < tierCost,
          title: 'Améliorer la capacité du Grenier (+2000 N par palier)',
          tooltipTitle: `Palier de Stockage ${Math.min(7, nextTier)}/7`,
          tooltipMeta: isTierMax
            ? `Cap max : ${calculateStorageDepotCapacity(b)} N`
            : `${tierCost} N · ${tierDur}s · +2000 N${nextUpkeep > 0 ? ` · Entretien ${nextUpkeep} N/vague` : ' · Sans entretien'}`,
          tooltipDesc:
            'Augmente le plafond de stockage de CE Grenier de +2 000 N. À partir du palier 5 (100/200/300 N par vague), un manque de nourriture suspend temporairement le plafond au palier 4 jusqu’au retour des réserves.',
          tooltipStatus: isTierMax
            ? { text: 'Palier maximal atteint (7/7 · 16 000 N)', tone: 'max' }
            : queueFull
              ? { text: 'File de recherche pleine (3/3)', tone: 'warn' }
              : resources.food < tierCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${tierCost} N)`, tone: 'warn' }
                : nextUpkeep > 0
                  ? { text: `Attention : consommera ${nextUpkeep} N à chaque vague`, tone: 'info' }
                  : undefined,
          onClick: () => engine?.queueStorageTierUpgrade(b.id),
        };

        headerHint = b.storageUpkeepPaused
          ? 'Veille Palier 4'
          : `Cap ${calculateStorageDepotCapacity(b)} N`;
      } else if (b.type === 'support_bastion') {
        const queueFull = localQueue.length >= MAX_RESEARCH_QUEUE;
        const linkedCount = b.linkedBuildingIds?.length || 0;
        const maxLinks = calculateSupportMaxLinks(b);
        const isLinkingThis = supportLinkSourceId === b.id;

        slots[0] = {
          id: 'support-link-mode',
          label: isLinkingThis ? 'Fin Lien' : 'Lier Bât.',
          topRight: `${linkedCount}/${maxLinks}`,
          sublabel: isLinkingThis ? 'ACTIF' : '1 BLOC',
          icon: <Link2 className="w-4 h-4 text-cyan-200" />,
          variant: 'blue',
          active: isLinkingThis,
          title: 'Sélectionner les bâtiments adjacents (1 bloc max) à protéger',
          tooltipTitle: 'Lier des Bâtiments Adjacents',
          tooltipMeta: `${linkedCount}/${maxLinks} bâtiments liés · Portée 1 bloc (diagonales incluses)`,
          tooltipDesc:
            'Active le mode liaison : cliquez sur un bâtiment allié adjacent (1 bloc autour) pour lui appliquer la réduction de dégâts ou retirer sa liaison.',
          onClick: () => engine?.enterSupportLinkMode(b.id),
        };

        const mitLvl = b.supportMitigationLevel || 0;
        const mitQueued = localQueue.filter((q) => q.upgradeId === 'supportMitigationLevel').length;
        const mitEffectiveLvl = mitLvl + mitQueued;
        const isMitMax = mitEffectiveLvl >= SUPPORT_MAX_MITIGATION_LEVEL;
        const mitCost = getSupportMitigationUpgradeCost(mitEffectiveLvl);
        const mitDur = getResearchDuration(Math.min(4, mitEffectiveLvl + 1));
        const curPct = Math.round(calculateSupportMitigationRatio(b) * 100);
        const nextPct = Math.min(70, Math.round((0.1 + (mitEffectiveLvl + 1) * 0.1) * 100));

        slots[1] = {
          id: 'support-upgrade-mitigation',
          label: 'Bouclier',
          topRight: `${mitLvl}/6`,
          sublabel: isMitMax ? '70% MAX' : `${mitCost}N`,
          icon: <Shield className="w-4 h-4 text-cyan-200" />,
          variant: 'purple',
          locked: isMitMax,
          disabled: isMitMax || queueFull || resources.food < mitCost,
          title: 'Améliorer la réduction de dégâts (+10% par palier jusqu’à 70%)',
          tooltipTitle: 'Réduction de Dégâts',
          tooltipMeta: isMitMax
            ? `Maximum atteint (${curPct}%)`
            : `${mitCost} N · ${mitDur}s · ${curPct}% → ${nextPct}% (+100 N réservoir)`,
          tooltipDesc:
            'Augmente de +10% la réduction de dégâts sur tous les bâtiments liés (jusqu’à 70%). Consomme le réservoir interne selon les dégâts bloqués.',
          tooltipStatus: isMitMax
            ? { text: 'Réduction maximale atteinte (70%)', tone: 'max' }
            : queueFull
              ? { text: 'File de recherche pleine (3/3)', tone: 'warn' }
              : resources.food < mitCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${mitCost} N)`, tone: 'warn' }
                : undefined,
          onClick: () => engine?.queueSupportMitigationUpgrade(b.id),
        };

        const linkLvl = b.supportLinkLevel || 0;
        const linkQueued = localQueue.filter((q) => q.upgradeId === 'supportLinkLevel').length;
        const linkEffectiveLvl = linkLvl + linkQueued;
        const isLinkMax = linkEffectiveLvl >= SUPPORT_LINK_UPGRADE_COSTS.length;
        const linkCost = getSupportLinkUpgradeCost(linkEffectiveLvl);
        const linkDur = getResearchDuration(linkEffectiveLvl + 1);

        slots[2] = {
          id: 'support-upgrade-links',
          label: '+1 Lien',
          topRight: `${maxLinks}/4`,
          sublabel: isLinkMax ? 'MAX' : `${linkCost}N·${linkDur}s`,
          icon: <Link2 className="w-4 h-4 text-amber-200" />,
          variant: 'orange',
          locked: isLinkMax,
          disabled: isLinkMax || queueFull || resources.food < linkCost,
          title: 'Augmenter le nombre de bâtiments protégés (200 N puis 500 N)',
          tooltipTitle: 'Capacité de Liaison (+1 Bâtiment)',
          tooltipMeta: isLinkMax
            ? 'Maximum atteint (4/4 bâtiments)'
            : `${linkCost} N · ${linkDur}s · ${2 + linkEffectiveLvl} → ${3 + linkEffectiveLvl} bâtiments liés`,
          tooltipDesc:
            'Permet à CE Bastion de Soutien de protéger jusqu’à 4 bâtiments adjacents simultanément.',
          tooltipStatus: isLinkMax
            ? { text: 'Capacité de liaison maximale (4/4)', tone: 'max' }
            : queueFull
              ? { text: 'File de recherche pleine (3/3)', tone: 'warn' }
              : resources.food < linkCost
                ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${linkCost} N)`, tone: 'warn' }
                : undefined,
          onClick: () => engine?.queueSupportLinkUpgrade(b.id),
        };

        headerHint =
          (b.internalFood || 0) <= 0
            ? 'Réservoir vide (0%)'
            : `Bouclier ${curPct}% · ${linkedCount}/${maxLinks}`;
      }

      // Personal Building Regeneration (2 levels max) available on ALL non-turret buildings (Slot 5 / Row 2 Col 1)
      const regenCfg = BUILDING_REGEN_UPGRADE_CONFIG;
      const regenLvl = b.buildingRegenLevel || 0;
      const isRegenMax = regenLvl >= regenCfg.maxLevel;
      const regenQueuedIdx = localQueue.findIndex((r) => r.upgradeId === 'buildingRegenLevel');
      const isRegenInQueue = regenQueuedIdx !== -1;
      const regenQueueFull = localQueue.length >= MAX_RESEARCH_QUEUE;
      const regenCost = getUpgradeCost(regenCfg, regenLvl).food;
      const regenDuration = getResearchDuration(regenLvl + 1);
      const regenDisabled = isRegenMax || isRegenInQueue || regenQueueFull || resources.food < regenCost;

      let regenStatus: CommandSlotSpec['tooltipStatus'];
      if (isRegenMax) {
        regenStatus = { text: 'Niveau maximum atteint (2/2 · +8 PV/sec)', tone: 'max' };
      } else if (isRegenInQueue) {
        regenStatus = { text: 'Auto-réparation déjà en cours sur ce bâtiment', tone: 'info' };
      } else if (regenQueueFull) {
        regenStatus = { text: 'File de recherche pleine (3/3)', tone: 'warn' };
      } else if (resources.food < regenCost) {
        regenStatus = {
          text: `Nourriture insuffisante (${Math.floor(resources.food)}/${regenCost} N)`,
          tone: 'warn',
        };
      }

      slots[5] = {
        id: 'building-regen',
        label: regenCfg.shortName,
        topRight: `${regenLvl}/${regenCfg.maxLevel}`,
        sublabel: isRegenInQueue
          ? 'EN COURS'
          : isRegenMax
            ? 'MAX'
            : `${regenCost}N·${regenDuration}s`,
        icon: <HeartPulse className="w-4 h-4 text-emerald-200" />,
        variant: 'emerald',
        locked: isRegenInQueue || isRegenMax,
        disabled: regenDisabled,
        title: `${regenCfg.name} (${regenLvl}/${regenCfg.maxLevel}) — ${regenCfg.description}`,
        tooltipTitle: regenCfg.name,
        tooltipMeta: isRegenMax
          ? 'Niveau maximum (+8 PV/s)'
          : `${regenCost} N · ${regenDuration}s · Personnel`,
        tooltipDesc: regenCfg.description,
        tooltipStatus: regenStatus,
        onClick: () => engine?.queueBuildingRegenUpgrade(b.id),
      };
    }

    // Slot 14 (bottom-right): Destroy building
    slots[14] = {
      id: 'building-destroy',
      label: 'Détruire',
      icon: <Trash2 className="w-4 h-4 text-rose-200" />,
      variant: 'red',
      title: 'Détruire ce bâtiment',
      tooltipTitle: 'Détruire le Bâtiment',
      tooltipMeta: 'Action irréversible',
      tooltipDesc: 'Démolit immédiatement ce bâtiment pour libérer les cases de mucus.',
      onClick: () => engine?.destroyBuilding(b),
    };
  } else if (hasQueenSelected && commandSubmenu === 'build') {
    headerTitle = 'Construction';
    headerHint = 'Échap : Retour';

    const buildSpecs: Array<{
      slot: number;
      type: BuildingType;
      label: string;
      key?: string;
      variant: CommandSlotSpec['variant'];
      icon: React.ReactNode;
    }> = [
      {
        slot: 0,
        type: 'harvester',
        label: 'Forager',
        key: formatCompactKeyCode(keybinds.buildHarvester),
        variant: 'emerald',
        icon: <Sprout className="w-4 h-4 text-emerald-200" />,
      },
      {
        slot: 1,
        type: 'storage_depot',
        label: 'Grenier',
        variant: 'orange',
        icon: <Package className="w-4 h-4 text-amber-200" />,
      },
      {
        slot: 2,
        type: 'mucus_spreader',
        label: 'Diffuseur',
        key: formatCompactKeyCode(keybinds.buildMucus),
        variant: 'purple',
        icon: <Sparkles className="w-4 h-4 text-fuchsia-200" />,
      },
      {
        slot: 3,
        type: 'defense_nest',
        label: 'Nid Déf.',
        key: formatCompactKeyCode(keybinds.buildDefenseNest),
        variant: 'purple',
        icon: <Shield className="w-4 h-4 text-purple-200" />,
      },
      {
        slot: 4,
        type: 'turret',
        label: 'Tourelle',
        key: formatCompactKeyCode(keybinds.buildTurret),
        variant: 'blue',
        icon: <Crosshair className="w-4 h-4 text-sky-200" />,
      },
      {
        slot: 5,
        type: 'soldier_chamber',
        label: 'Caserne',
        key: formatCompactKeyCode(keybinds.buildSoldierChamber),
        variant: 'red',
        icon: <Swords className="w-4 h-4 text-rose-200" />,
      },
      {
        slot: 6,
        type: 'spitter_den',
        label: 'Repaire',
        key: formatCompactKeyCode(keybinds.buildSpitterDen),
        variant: 'emerald',
        icon: <Droplets className="w-4 h-4 text-lime-200" />,
      },
      {
        slot: 7,
        type: 'titan_chamber',
        label: isFireQueen ? 'Tit. Feu' : 'Titans',
        key: formatCompactKeyCode(keybinds.buildTitanChamber),
        variant: isFireQueen ? 'red' : 'purple',
        icon: isFireQueen ? (
          <Flame className="w-4 h-4 text-orange-200" />
        ) : (
          <Crown className="w-4 h-4 text-indigo-200" />
        ),
      },
      {
        slot: 8,
        type: 'support_bastion',
        label: 'Soutien',
        variant: 'blue',
        icon: <Link2 className="w-4 h-4 text-cyan-200" />,
      },
    ];

    for (const item of buildSpecs) {
      const cfg = BUILDING_CONFIGS[item.type];
      const isStorage = item.type === 'storage_depot';
      const isHarvester = item.type === 'harvester';
      const isStorageAtCap = isStorage && storageDepotCount >= STORAGE_DEPOT_MAX_COUNT;
      const isHarvesterAtCap = isHarvester && harvesterCount >= HARVESTER_MAX_COUNT;
      const isAtCap = isStorageAtCap || isHarvesterAtCap;
      const effectiveCost = getBuildingDynamicCost(item.type, storageDepotCount);

      slots[item.slot] = {
        id: `build-${item.type}`,
        label: item.label,
        topRight: isStorage
          ? `${storageDepotCount}/${STORAGE_DEPOT_MAX_COUNT}`
          : isHarvester
            ? `${harvesterCount}/${HARVESTER_MAX_COUNT}`
            : undefined,
        sublabel: isStorageAtCap
          ? `MAX ${STORAGE_DEPOT_MAX_COUNT}/${STORAGE_DEPOT_MAX_COUNT}`
          : isHarvesterAtCap
            ? `MAX ${HARVESTER_MAX_COUNT}/${HARVESTER_MAX_COUNT}`
            : `${effectiveCost} N`,
        hotkey: item.key,
        icon: item.icon,
        variant: item.variant,
        active: engine?.buildMode === item.type,
        locked: isAtCap,
        disabled: isAtCap || resources.food < effectiveCost,
        title: `${cfg.name} (${effectiveCost} N) — ${cfg.description}`,
        tooltipTitle: cfg.name,
        tooltipMeta: isStorageAtCap
          ? `Limite atteinte (${STORAGE_DEPOT_MAX_COUNT}/${STORAGE_DEPOT_MAX_COUNT} Greniers)`
          : isHarvesterAtCap
            ? `Limite atteinte (${HARVESTER_MAX_COUNT}/${HARVESTER_MAX_COUNT} Forager Nests)`
            : `${effectiveCost} N · Emprise ${cfg.tileWidth}×${cfg.tileHeight}${item.key ? ` · [${item.key}]` : ''}`,
        tooltipDesc: cfg.description,
        tooltipStatus: isStorageAtCap
          ? { text: `Maximum ${STORAGE_DEPOT_MAX_COUNT} Greniers de Stockage construits`, tone: 'max' }
          : isHarvesterAtCap
            ? { text: `Maximum ${HARVESTER_MAX_COUNT} Forager Nests construits — améliorations ×2 / ×4 débloquées`, tone: 'max' }
            : resources.food < effectiveCost
              ? { text: `Nourriture insuffisante (${Math.floor(resources.food)}/${effectiveCost} N)`, tone: 'warn' }
              : undefined,
        onClick: () => toggleBuild(item.type),
      };
    }

    slots[14] = {
      id: 'submenu-back-build',
      label: 'Retour',
      hotkey: 'Éch',
      icon: <ArrowLeft className="w-4 h-4 text-amber-200" />,
      variant: 'neutral',
      title: 'Revenir aux ordres de la Reine [Échap]',
      tooltipTitle: 'Retour aux Ordres',
      tooltipMeta: 'Raccourci [Échap]',
      tooltipDesc: 'Revient à la grille principale de commandement de la Reine.',
      onClick: () => onChangeCommandSubmenu('root'),
    };
  } else if (hasQueenSelected && commandSubmenu === 'upgrades') {
    headerTitle = 'Améliorations';
    headerHint = `File ${queenResearchQueue.length}/3`;

    // Row 1 (0..3): 4 General colony upgrades; Row 2 (5..7): 3 Specialized upgrades
    const slotMap = [0, 1, 2, 3, 5, 6, 7];
    const queueFull = queenResearchQueue.length >= MAX_RESEARCH_QUEUE;

    QUEEN_UPGRADE_CONFIGS.forEach((cfg, idx) => {
      const slotIdx = slotMap[idx];
      if (slotIdx === undefined) return;
      const currentLvl = upgrades[cfg.id] || 0;
      const isMax = currentLvl >= cfg.maxLevel;
      const queuedIdx = queenResearchQueue.findIndex((r) => r.upgradeId === cfg.id);
      const isInQueue = queuedIdx !== -1;
      const cost = getUpgradeCost(cfg, currentLvl).food;
      const duration = getResearchDuration(currentLvl + 1);
      const disabled = isMax || isInQueue || queueFull || resources.food < cost;

      let tooltipStatus: CommandSlotSpec['tooltipStatus'];
      if (isMax) {
        tooltipStatus = { text: 'Niveau maximum atteint', tone: 'max' };
      } else if (isInQueue) {
        tooltipStatus = {
          text:
            queuedIdx === 0
              ? 'Recherche actuellement en cours'
              : `Déjà dans la file d’attente (#${queuedIdx + 1})`,
          tone: 'info',
        };
      } else if (queueFull) {
        tooltipStatus = { text: 'File de recherche pleine (3/3)', tone: 'warn' };
      } else if (resources.food < cost) {
        tooltipStatus = {
          text: `Nourriture insuffisante (${Math.floor(resources.food)}/${cost} N)`,
          tone: 'warn',
        };
      }

      slots[slotIdx] = {
        id: `queen-upg-${cfg.id}`,
        label: cfg.shortName,
        topRight: `${currentLvl}/${cfg.maxLevel}`,
        sublabel: isInQueue
          ? queuedIdx === 0
            ? 'EN COURS'
            : 'EN FILE'
          : isMax
            ? 'MAX'
            : `${cost}N·${duration}s`,
        icon: renderUpgradeIcon(cfg.id, 'w-4 h-4 text-amber-100'),
        variant: 'orange',
        locked: isInQueue || isMax,
        disabled,
        title: `${cfg.name} (${currentLvl}/${cfg.maxLevel}) — ${cfg.description}`,
        tooltipTitle: cfg.name,
        tooltipMeta: isMax
          ? 'Niveau maximum'
          : `${cost} N · ${duration}s · ${cfg.category === 'general' ? 'Colonie' : 'Spécialisée'}`,
        tooltipDesc: cfg.description,
        tooltipStatus,
        onClick: () => engine?.queueQueenUpgrade(cfg.id),
      };
    });

    slots[14] = {
      id: 'submenu-back-upgrades',
      label: 'Retour',
      hotkey: 'Éch',
      icon: <ArrowLeft className="w-4 h-4 text-amber-200" />,
      variant: 'neutral',
      title: 'Revenir aux ordres de la Reine [Échap]',
      tooltipTitle: 'Retour aux Ordres',
      tooltipMeta: 'Raccourci [Échap]',
      tooltipDesc: 'Revient à la grille principale de commandement de la Reine.',
      onClick: () => onChangeCommandSubmenu('root'),
    };
  } else if (hasQueenSelected) {
    headerTitle = isFireQueen ? 'Reine de Feu' : 'Reine';
    headerHint = 'Ordres';

    // Row 1 (0..4): Purple movement & tactical orders
    fillTacticalOrdersRow();

    const kBreak = formatKeyCode(keybinds.queenBreakWall);
    // Row 2 Col 1 (slot 5): Red Briser Mur Mode (select wall to break — cardinal or diagonal)
    slots[5] = {
      id: 'break-wall',
      label: 'Briser',
      sublabel: queenMiningMode ? (canQueenBreak ? '20 ÉN' : 'DGT') : 'DGT',
      hotkey: formatCompactKeyCode(keybinds.queenBreakWall),
      icon: <Pickaxe className="w-4 h-4 text-amber-200" />,
      variant: 'red',
      active: commandCursor === 'break_wall',
      title: `Mode Briser un mur [${kBreak}] — cliquez ensuite sur un mur`,
      tooltipTitle: 'Mode Briser un Mur',
      tooltipMeta: `Raccourci [${kBreak}] · Clic Gauche sur un mur`,
      tooltipDesc: queenMiningMode
        ? 'Active le ciblage de mur (droit ou en diagonale). Mode Minage ACTIF : pulvérise instantanément pour 20 ÉN, sinon casse avec les dégâts améliorés.'
        : 'Active le ciblage de mur (droit ou en diagonale). Mode Minage DÉSACTIVÉ : la Reine brise le mur avec ses dégâts d’amélioration sans dépenser d’énergie.',
      onClick: () => engine?.setCommandCursor(commandCursor === 'break_wall' ? null : 'break_wall'),
    };

    // Row 2 Col 2 (slot 6): Queen Energy Mining Mode Toggle (20 ÉN instant smash vs 0 ÉN upgraded damage)
    slots[6] = {
      id: 'queen-mining-mode',
      label: 'Minage',
      sublabel: queenMiningMode ? '20 ÉN' : 'OFF',
      icon: <Sparkles className={`w-4 h-4 ${queenMiningMode ? 'text-cyan-300' : 'text-stone-400'}`} />,
      variant: queenMiningMode ? 'blue' : 'neutral',
      active: queenMiningMode,
      title: queenMiningMode
        ? 'Mode Minage ACTIF (20 ÉN / mur instantané) — cliquer pour désactiver'
        : 'Mode Minage DÉSACTIVÉ (dégâts améliorés, 0 ÉN) — cliquer pour activer',
      tooltipTitle: 'Mode Minage de la Reine',
      tooltipMeta: queenMiningMode ? 'ACTIF · 20 Énergie / mur' : 'DÉSACTIVÉ · 0 Énergie (dégâts d’amélioration)',
      tooltipDesc:
        'Actif : la Reine pulvérise instantanément le mur ciblé pour 20 Énergie. Désactivé : elle économise son énergie et brise les murs selon son niveau d’amélioration de dégâts.',
      tooltipStatus:
        queenMiningMode && !canQueenBreak
          ? { text: `Énergie < 20 (${Math.floor(queenEnergy)}/20 ÉN) · bascule en dégâts`, tone: 'info' }
          : undefined,
      onClick: () => engine?.toggleQueenMiningMode(),
    };

    // Row 3 Col 1 (slot 10): Blue Construire submenu
    slots[10] = {
      id: 'queen-open-build',
      label: 'Bâtir',
      icon: <Hammer className="w-4 h-4 text-sky-200" />,
      variant: 'blue',
      active: Boolean(engine?.buildMode),
      title: 'Ouvrir le menu de construction de la colonie',
      tooltipTitle: 'Menu de Construction',
      tooltipMeta: '9 bâtiments',
      tooltipDesc: 'Ouvre les plans de construction de la colonie sur cette grille.',
      onClick: () => onChangeCommandSubmenu('build'),
    };

    // Row 3 Col 2 (slot 11): Orange Améliorations submenu
    slots[11] = {
      id: 'queen-open-upgrades',
      label: 'Amélior.',
      topRight: queenResearchQueue.length > 0 ? `${queenResearchQueue.length}/3` : undefined,
      icon: <Dna className="w-4 h-4 text-amber-100" />,
      variant: 'orange',
      title: 'Ouvrir les améliorations de la colonie',
      tooltipTitle: 'Améliorations de la Colonie',
      tooltipMeta: `File ${queenResearchQueue.length}/${MAX_RESEARCH_QUEUE}`,
      tooltipDesc: 'Affiche les 7 recherches d’évolution génétique de la colonie à la place de la grille.',
      onClick: () => onChangeCommandSubmenu('upgrades'),
    };
  } else if (hasAnyUnitSelected) {
    headerTitle = selectedAnts.length > 1 ? `Escouade (${selectedAnts.length})` : 'Ordres';
    fillTacticalOrdersRow();

    if (hasWallBreakerSelected) {
      const kBreak = formatKeyCode(keybinds.queenBreakWall);
      slots[5] = {
        id: 'break-wall',
        label: 'Briser',
        sublabel: 'MUR',
        hotkey: formatCompactKeyCode(keybinds.queenBreakWall),
        icon: <Pickaxe className="w-4 h-4 text-amber-200" />,
        variant: 'red',
        active: commandCursor === 'break_wall',
        title: `Mode Briser un mur [${kBreak}] — cliquez ensuite sur un mur`,
        tooltipTitle: 'Mode Briser un Mur',
        tooltipMeta: `Raccourci [${kBreak}] · Clic Gauche sur un mur`,
        tooltipDesc:
          'Active le mode casse-mur pour les Soldats et Ouvrières sélectionnés (accès frontal ou diagonal). Les dégâts sur le mur dépendent du niveau d’amélioration de la colonie.',
        onClick: () => engine?.setCommandCursor(commandCursor === 'break_wall' ? null : 'break_wall'),
      };
    }

    const selectedSpitters = selectedAnts.filter((a) => a.caste === 'spitter' && a.hp > 0);
    if (selectedSpitters.length > 0) {
      const eligibleBase = selectedSpitters.filter(
        (a) => a.spitterForm !== 'heavy' && !a.isMorphing
      );
      const morphingCount = selectedSpitters.filter((a) => a.isMorphing).length;
      const heavyCount = selectedSpitters.filter((a) => a.spitterForm === 'heavy').length;
      const morphSlot = hasWallBreakerSelected ? 6 : 5;
      const allHeavy = eligibleBase.length === 0 && morphingCount === 0 && heavyCount > 0;
      const allMorphing = eligibleBase.length === 0 && morphingCount > 0;

      slots[morphSlot] = {
        id: 'morph-heavy-spitter',
        label: allMorphing ? 'Mutation' : allHeavy ? 'Lourd ✓' : 'Artilleur',
        sublabel: allMorphing ? 'ŒUF' : allHeavy ? 'FORME 2' : `${HEAVY_SPITTER_MORPH_DURATION}s`,
        topRight: eligibleBase.length > 0 ? `${HEAVY_SPITTER_MORPH_COST} N` : undefined,
        icon: <Dna className="w-4 h-4 text-lime-200" />,
        variant: 'orange',
        active: allMorphing || allHeavy,
        disabled: eligibleBase.length === 0 || resources.food < HEAVY_SPITTER_MORPH_COST,
        title: allHeavy
          ? 'Déjà muté en Artilleur Lourd (canon dorsal)'
          : allMorphing
            ? 'Mutation en cours dans le cocon-œuf'
            : `Muter en Artilleur Lourd (${HEAVY_SPITTER_MORPH_COST} N · ${HEAVY_SPITTER_MORPH_DURATION}s)`,
        tooltipTitle: 'Muter : Artilleur Lourd',
        tooltipMeta: allHeavy
          ? 'Forme 2 active'
          : `${HEAVY_SPITTER_MORPH_COST} N · ${HEAVY_SPITTER_MORPH_DURATION}s (Œuf-Cocon)`,
        tooltipDesc:
          'Enferme le Cracheur dans un œuf-cocon pour le transformer en Artilleur Lourd avec canon dorsal à mortier d’acide (+75 PV, portée +75, dégâts ×1,7 et éclaboussure de zone). À sa mort, le nid réengendre un Cracheur de base.',
        onClick: () => engine?.morphSelectedSpittersToHeavy(),
      };
    }
  }

  const hoveredSlot = !compact && hoveredSlotId
    ? slots.find((s) => s !== null && s.id === hoveredSlotId) ?? null
    : null;

  return (
    <div
      className={`pointer-events-auto relative ${compact ? 'w-full' : 'w-[356px] shrink-0'}`}
      onMouseLeave={() => setHoveredSlotId(null)}
    >
      {/* Dedicated Hover Inspection Panel positioned cleanly in the upper-right Pink Zone */}
      {hoveredSlot && (
        <div
          data-testid="command-hover-tooltip"
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-2 w-[356px] z-30 df-hud-panel overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.85)]"
        >
          <div className="df-hud-header px-3 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="shrink-0">{hoveredSlot.icon}</span>
              <span className="font-display text-[11px] font-bold tracking-[0.12em] uppercase text-amber-100 truncate">
                {hoveredSlot.tooltipTitle || hoveredSlot.label}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {hoveredSlot.topRight && (
                <span className="df-kbd px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-amber-300 tabular-nums">
                  {hoveredSlot.topRight}
                </span>
              )}
              {hoveredSlot.hotkey && (
                <span className="df-kbd px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-amber-200">
                  {hoveredSlot.hotkey}
                </span>
              )}
            </div>
          </div>

          <div className="px-3 py-2.5 space-y-1.5 bg-[#0c0806]/95">
            {hoveredSlot.tooltipMeta && (
              <div className="text-[11px] font-mono font-semibold text-amber-300/95 tabular-nums">
                {hoveredSlot.tooltipMeta}
              </div>
            )}
            <p className="text-[12px] text-stone-200 leading-relaxed">
              {hoveredSlot.tooltipDesc || hoveredSlot.title}
            </p>
            {hoveredSlot.tooltipStatus && (
              <div
                className={`pt-1 text-[11px] font-mono font-semibold ${
                  hoveredSlot.tooltipStatus.tone === 'warn'
                    ? 'text-rose-300'
                    : hoveredSlot.tooltipStatus.tone === 'max'
                      ? 'text-emerald-300'
                      : 'text-sky-300'
                }`}
              >
                {hoveredSlot.tooltipStatus.text}
              </div>
            )}
          </div>
        </div>
      )}

      <div
        className={compact ? 'w-full' : 'df-hud-panel w-full overflow-hidden'}
        data-testid="command-card"
      >
        {/* Header Bar (Desktop framed, Mobile lightweight) */}
        <div
          className={`flex items-center justify-between ${
            compact
              ? 'pb-1.5 mb-1.5 [@media(max-height:540px)]:pb-1 [@media(max-height:540px)]:mb-1 border-b border-amber-900/40'
              : 'df-hud-header px-2.5 py-1.5'
          }`}
        >
          <span className="font-display text-[11px] font-bold tracking-[0.15em] uppercase text-amber-200 truncate">
            {headerTitle}
          </span>
          {headerHint && (
            <span className="text-[9px] font-mono text-amber-300/80 uppercase tracking-wider shrink-0">
              {headerHint}
            </span>
          )}
        </div>

        {/* 5x3 Forged Square Command Grid */}
        <div
          className={
            compact
              ? 'grid grid-cols-5 gap-1.5 [@media(max-height:540px)]:gap-1'
              : 'p-2 grid grid-cols-5 grid-rows-3 gap-1.5'
          }
        >
          {slots.map((slot, idx) => {
            if (!slot) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={`df-cmd-slot-empty ${
                    compact ? 'h-[52px] [@media(max-height:540px)]:h-[45px]' : 'h-[56px]'
                  }`}
                  aria-hidden="true"
                />
              );
            }

            const slotClasses = [
              'df-cmd-slot',
              VARIANT_CLASSES[slot.variant],
              slot.active ? 'df-cmd-slot-active' : '',
              slot.locked ? 'df-cmd-slot-locked' : '',
              compact ? 'h-[52px] [@media(max-height:540px)]:h-[45px]' : 'h-[56px]',
              'px-1 py-1 [@media(max-height:540px)]:py-0.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none overflow-hidden',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={slot.id}
                onMouseEnter={() => {
                  if (!compact) setHoveredSlotId(slot.id);
                }}
                onMouseLeave={() => {
                  if (!compact) {
                    setHoveredSlotId((curr) => (curr === slot.id ? null : curr));
                  }
                }}
                className="relative"
              >
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={slot.disabled}
                  onFocus={() => {
                    if (!compact) setHoveredSlotId(slot.id);
                  }}
                  onBlur={() => {
                    if (!compact) {
                      setHoveredSlotId((curr) => (curr === slot.id ? null : curr));
                    }
                  }}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    slot.onClick();
                  }}
                  className={`${slotClasses} w-full`}
                  title={compact ? slot.title : undefined}
                  aria-label={slot.label}
                  data-testid={`cmd-${slot.id}`}
                >
                  {/* Hotkey (top-left) */}
                  {slot.hotkey && (
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono font-bold text-amber-200/85 leading-none">
                      {slot.hotkey}
                    </span>
                  )}

                  {/* Level / Queue Counter (top-right) */}
                  {slot.topRight && (
                    <span className="absolute top-0.5 right-1 text-[8px] font-mono font-bold text-amber-300 leading-none tabular-nums">
                      {slot.topRight}
                    </span>
                  )}

                  {/* Center Icon */}
                  <span className="mt-0.5 shrink-0">{slot.icon}</span>

                  {/* Primary Short Label */}
                  <span className="text-[9px] font-display font-bold tracking-wide text-amber-50 leading-none truncate max-w-full">
                    {slot.label}
                  </span>

                  {/* Sublabel (Cost / Time / Status) */}
                  {slot.sublabel && (
                    <span className="text-[8px] font-mono font-semibold text-amber-200/90 leading-none tabular-nums truncate max-w-full">
                      {slot.sublabel}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
