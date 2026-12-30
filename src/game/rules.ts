/**
 * Ant Colony - StarCraft II Arcade Sim
 * Pure Game Rules, Balancing Math & State Transitions
 * Single Resource Economy, Queen Energy, Multi-Tile Den Buildings, Turrets & Mucus Spreader
 */

import {
  AntCaste,
  UpgradesState,
  EnemyType,
  ColonyResources,
  BuildingType,
  QueenUpgradeId,
  TurretUpgradeId,
  BuildingUpgradeId,
  ResearchQueueItem,
} from './types';

export interface CasteConfig {
  caste: AntCaste;
  name: string;
  foodCost: number;
  maxHp: number;
  speed: number;
  damage: number;
  range: number;
  attackCooldown: number;
  radius: number;
  description: string;
}

export const CASTE_CONFIGS: Record<AntCaste, CasteConfig> = {
  worker: {
    caste: 'worker',
    name: 'Ouvrière (Worker)',
    foodCost: 20,
    maxHp: 45,
    speed: 125,
    damage: 4,
    range: 22,
    attackCooldown: 1.0,
    radius: 9,
    description: 'Récolte la nourriture dans la zone centrale et creuse les galeries.',
  },
  soldier: {
    caste: 'soldier',
    name: 'Soldat (Warrior)',
    foodCost: 45,
    maxHp: 130,
    speed: 105,
    damage: 18,
    range: 26,
    attackCooldown: 0.7,
    radius: 13,
    description: 'Mandibules tranchantes et carapace renforcée pour broyer les intrus.',
  },
  spitter: {
    caste: 'spitter',
    name: 'Cracheuse d’Acide (Acid Spitter)',
    foodCost: 60,
    maxHp: 85,
    speed: 95,
    damage: 24,
    range: 160,
    attackCooldown: 1.2,
    radius: 11,
    description: 'Attaque à distance projetant de l’acide formique corrosive.',
  },
  titan: {
    caste: 'titan',
    name: 'Garde Titan (Super-Major)',
    foodCost: 120,
    maxHp: 320,
    speed: 80,
    damage: 42,
    range: 32,
    attackCooldown: 0.9,
    radius: 18,
    description: 'Colosse blindé avec frappe de zone destructrice et provocation.',
  },
  queen: {
    caste: 'queen',
    name: 'Reine de la Colonie (Colony Queen)',
    foodCost: 0,
    maxHp: 800,
    speed: 45,
    damage: 35,
    range: 40,
    attackCooldown: 0.8,
    radius: 26,
    description: 'Briseuse de roches (20 Énergie/bloc, max 150 Én). Plus rapide sur le mucus.',
  },
  temp_guard: {
    caste: 'temp_guard',
    name: 'Garde Défensif Temporaire',
    foodCost: 0,
    maxHp: 65,
    speed: 115,
    damage: 14,
    range: 24,
    attackCooldown: 0.7,
    radius: 10,
    description: 'Unité temporaire générée par le Nid Défensif à 1 bloc. Attaque uniquement, ne récolte jamais.',
  },
};

export interface BuildingConfig {
  type: BuildingType;
  name: string;
  costFood: number;
  maxHp: number;
  radius: number;
  tileWidth: number;
  tileHeight: number;
  popBonus?: number;
  description: string;
}

export const STARTING_FOOD = 300;
export const QUEEN_MAX_ENERGY = 150;
export const QUEEN_MUCUS_SPEED_MULTIPLIER = 1.45; // +45% movement speed for the Queen on mucus
export const WORKER_MAX_CARRY_CAPACITY = 10;

/**
 * Progressive costs for Harvester specializations
 */
export function getStealthUpgradeCost(currentCount: number): number {
  return 5 + Math.max(0, currentCount);
}

export function getPassiveUpgradeCost(currentCount: number): number {
  return 10 + Math.max(0, currentCount);
}

/**
 * Total progressive food cost to convert `countToConvert` Forager Nests to Passive Siphon at once
 */
export function calculateBatchSiphonCost(currentPassiveCount: number, countToConvert: number): number {
  let total = 0;
  for (let i = 0; i < Math.max(0, countToConvert); i++) {
    total += getPassiveUpgradeCost(currentPassiveCount + i);
  }
  return total;
}

export const BUILDING_CONFIGS: Record<BuildingType, BuildingConfig> = {
  harvester: {
    type: 'harvester',
    name: 'Forager Nest',
    costFood: 50,
    maxHp: 200,
    radius: 20,
    tileWidth: 1,
    tileHeight: 1,
    description: "Nid d'ouvrières de récolte (max 20 par colonie). Déviation intelligente vers un nid libre si le tampon est plein. Améliorations personnelles ×2 (1 500 N) et ×4 (3 500 N) débloquées à 20/20 nids posés.",
  },
  defense_nest: {
    type: 'defense_nest',
    name: 'Nid Défensif',
    costFood: 65,
    maxHp: 300,
    radius: 22,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Génère 2 gardes (jusqu’à 5 via amélioration personnelle) qui défendent la zone et se régénèrent s’ils meurent. Bave ralentissante disponible.',
  },
  soldier_chamber: {
    type: 'soldier_chamber',
    name: 'Caserne de Soldats (1x1)',
    costFood: 50,
    maxHp: 250,
    radius: 22,
    tileWidth: 1,
    tileHeight: 1,
    popBonus: 15,
    description: 'Bâtiment 1x1 (50 N). Produit 1 Soldat de base. Possibilité d’acheter jusqu’à 10 fourmis supplémentaires (60 N, puis +10 N).',
  },
  spitter_den: {
    type: 'spitter_den',
    name: 'Repaire de Cracheurs (2x1)',
    costFood: 50,
    maxHp: 280,
    radius: 30,
    tileWidth: 2,
    tileHeight: 1,
    popBonus: 15,
    description: 'Bâtiment 2x1 (50 N). Produit 1 Cracheuse de base. Possibilité d’acheter jusqu’à 10 fourmis supplémentaires (60 N, puis +10 N).',
  },
  titan_chamber: {
    type: 'titan_chamber',
    name: 'Chambre des Titans (2x2)',
    costFood: 120,
    maxHp: 500,
    radius: 44,
    tileWidth: 2,
    tileHeight: 2,
    popBonus: 20,
    description: 'Bâtiment 2x2. Permet d’acheter un Colosse Titan pour 200 Nourriture avec temps de production. Ne produit pas de titans indéfiniment.',
  },
  turret: {
    type: 'turret',
    name: 'Tourelle Défensive (1x1)',
    costFood: 100,
    maxHp: 350,
    radius: 20,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Tourelle sentinelle tirant des épines acérées. Améliorations dédiées de Dégâts, Portée, Régénération et PV.',
  },
  mucus_spreader: {
    type: 'mucus_spreader',
    name: 'Épandeur de Mucus (1x1)',
    costFood: 300,
    maxHp: 350,
    radius: 20,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Génère du mucus en cercle de 3,5 blocs autour de lui. Consomme 2 Nourriture toutes les 4s en entretien.',
  },
  storage_depot: {
    type: 'storage_depot',
    name: 'Grenier de Stockage (1x1)',
    costFood: 50,
    maxHp: 320,
    radius: 22,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Stocke jusqu’à 2 000 N (+2 000/palier jusqu’à 16 000 N). Max 3 (50 / 300 / 500 N). 2 ouvriers porteurs (jusqu’à 4) collectent la nourriture des Forager Nests.',
  },
  support_bastion: {
    type: 'support_bastion',
    name: 'Bastion de Soutien (1x1)',
    costFood: 220,
    maxHp: 360,
    radius: 22,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Réduit les dégâts subis (10% → 70%) par 2 à 4 bâtiments adjacents (à 1 bloc max) en consommant son stock interne, ravitaillé par son ouvrier.',
  },
};

// ============================================================
// STORAGE DEPOT (GRENIER DE STOCKAGE) CONSTANTS & PURE MATH
// ============================================================
export const STORAGE_DEPOT_MAX_COUNT = 3;
export const STORAGE_DEPOT_BUILD_COSTS = [50, 300, 500] as const;
export const BASE_NO_DEPOT_FOOD_CAP = 300;
export const HARVESTER_MAX_COUNT = 20;
export const HARVESTER_LOCAL_FOOD_CAP = 120;
export const HARVESTER_PRODUCTION_MAX_LEVEL = 2;
export const HARVESTER_PRODUCTION_UPGRADE_COSTS = [1500, 3500] as const;
export const HARVESTER_PRODUCTION_UPGRADE_DURATIONS = [14, 22] as const;
export const STORAGE_CARRIER_CAPACITY = 35;

export function getHarvesterProductionMultiplier(level: number = 0): number {
  const clamped = Math.max(0, Math.min(HARVESTER_PRODUCTION_MAX_LEVEL, Math.floor(level)));
  if (clamped === 1) return 2;
  if (clamped >= 2) return 4;
  return 1;
}

export function getHarvesterLocalFoodCap(level: number = 0): number {
  return HARVESTER_LOCAL_FOOD_CAP * getHarvesterProductionMultiplier(level);
}

export function getHarvesterProductionUpgradeCost(currentLevel: number = 0): number {
  const idx = Math.max(
    0,
    Math.min(HARVESTER_PRODUCTION_UPGRADE_COSTS.length - 1, Math.floor(currentLevel))
  );
  return HARVESTER_PRODUCTION_UPGRADE_COSTS[idx];
}

export function getHarvesterProductionUpgradeDuration(targetLevel: number = 1): number {
  const idx = Math.max(
    0,
    Math.min(HARVESTER_PRODUCTION_UPGRADE_DURATIONS.length - 1, Math.floor(targetLevel) - 1)
  );
  return HARVESTER_PRODUCTION_UPGRADE_DURATIONS[idx];
}

export function countTeamHarvesters(
  buildings: Array<{ type: BuildingType; team?: string; hp?: number }>,
  team?: string
): number {
  let count = 0;
  for (const b of buildings) {
    if (b.type !== 'harvester') continue;
    if (b.hp !== undefined && b.hp <= 0) continue;
    if (team && b.team && b.team !== team) continue;
    count++;
  }
  return count;
}

/**
 * Selects the optimal friendly Forager Nest for a carrying worker to deposit into.
 * When Storage Depots are active, accounts for BOTH current localFood AND food already
 * being carried by OTHER workers currently heading to each nest (projected capacity),
 * so trailing workers redirect immediately to an available nest instead of queuing at a full one.
 */
export function selectSmartForagerDepositTarget<
  TB extends {
    id: string;
    type: BuildingType;
    team?: string;
    hp: number;
    worldX: number;
    worldY: number;
    localFood?: number;
    localFoodCapacity?: number;
    harvesterProductionLevel?: number;
  }
>(
  worker: {
    id: string;
    x: number;
    y: number;
    team?: string;
    assignedBuildingId?: string;
    depositTargetBuildingId?: string;
  },
  buildings: TB[],
  allAnts: Array<{
    id: string;
    hp: number;
    caste: string;
    team?: string;
    carryingAmount: number;
    depositTargetBuildingId?: string;
    workerRole?: string;
  }>,
  hasActiveStorageDepot: boolean
): TB | null {
  const friendlyHarvesters = buildings.filter(
    (b) => b.type === 'harvester' && b.hp > 0 && (!worker.team || !b.team || b.team === worker.team)
  );
  if (friendlyHarvesters.length === 0) return null;

  // Without Storage Depots, deposits credit colony food directly (no per-nest buffer limit)
  if (!hasActiveStorageDepot) {
    let best: TB = friendlyHarvesters[0];
    let bestDist = Infinity;
    for (const h of friendlyHarvesters) {
      const d = Math.hypot(h.worldX - worker.x, h.worldY - worker.y);
      if (d < bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return best;
  }

  // Sum projected incoming food from OTHER carrying harvester workers already heading to each nest
  const incomingByNest = new Map<string, number>();
  for (const other of allAnts) {
    if (other.id === worker.id) continue;
    if (other.hp <= 0 || other.caste !== 'worker') continue;
    if (other.workerRole && other.workerRole !== 'harvester') continue;
    if (worker.team && other.team && other.team !== worker.team) continue;
    if (other.carryingAmount <= 0 || !other.depositTargetBuildingId) continue;
    incomingByNest.set(
      other.depositTargetBuildingId,
      (incomingByNest.get(other.depositTargetBuildingId) || 0) + other.carryingAmount
    );
  }

  const getNestCap = (b: TB) =>
    b.localFoodCapacity || getHarvesterLocalFoodCap(b.harvesterProductionLevel || 0);

  // Tier 1: Closest nest with projected free space > 0 (tiny 18px hysteresis for current target to avoid jitter)
  let bestProjected: TB | null = null;
  let bestProjectedScore = Infinity;

  // Tier 2 fallback: Closest nest with physical free space > 0 (even if another worker is en route)
  let bestPhysical: TB | null = null;
  let bestPhysicalDist = Infinity;

  // Tier 3 fallback: Home building or closest nest (when 100% of nests are physically full)
  let closestAny: TB = friendlyHarvesters[0];
  let closestAnyDist = Infinity;
  let homeNest: TB | null = null;

  for (const h of friendlyHarvesters) {
    const cap = getNestCap(h);
    const current = h.localFood || 0;
    const physicalFree = Math.max(0, cap - current);
    const reserved = incomingByNest.get(h.id) || 0;
    const projectedFree = Math.max(0, physicalFree - reserved);
    const dist = Math.hypot(h.worldX - worker.x, h.worldY - worker.y);

    if (h.id === worker.assignedBuildingId) {
      homeNest = h;
    }
    if (dist < closestAnyDist) {
      closestAnyDist = dist;
      closestAny = h;
    }
    if (physicalFree > 0 && dist < bestPhysicalDist) {
      bestPhysicalDist = dist;
      bestPhysical = h;
    }
    if (projectedFree > 0) {
      const score = h.id === worker.depositTargetBuildingId ? dist - 18 : dist;
      if (score < bestProjectedScore) {
        bestProjectedScore = score;
        bestProjected = h;
      }
    }
  }

  return bestProjected || bestPhysical || homeNest || closestAny;
}

export const STORAGE_BASE_WORKERS = 2;
export const STORAGE_MAX_WORKERS = 4;
export const STORAGE_WORKER_UPGRADE_COSTS = [200, 500] as const;

export const STORAGE_BASE_CAPACITY = 2000;
export const STORAGE_TIER_STEP = 2000;
export const STORAGE_MAX_TIER = 7;
export const STORAGE_FREE_UPKEEP_TIER = 4;
export const STORAGE_TIER_UPGRADE_COSTS = [1000, 1600, 2400, 3500, 5000, 7000, 9500] as const;
export const STORAGE_TIER_WAVE_UPKEEP: Record<number, number> = {
  5: 100,
  6: 200,
  7: 300,
};

export function getStorageDepotBuildCost(existingCount: number): number {
  const idx = Math.max(0, Math.min(STORAGE_DEPOT_BUILD_COSTS.length - 1, Math.floor(existingCount)));
  return STORAGE_DEPOT_BUILD_COSTS[idx];
}

export function getBuildingDynamicCost(
  type: BuildingType,
  existingStorageCount: number = 0
): number {
  if (type === 'storage_depot') {
    return getStorageDepotBuildCost(existingStorageCount);
  }
  return BUILDING_CONFIGS[type].costFood;
}

export function getStorageWorkerUpgradeCost(currentLevel: number): number {
  const idx = Math.max(0, Math.min(STORAGE_WORKER_UPGRADE_COSTS.length - 1, Math.floor(currentLevel)));
  return STORAGE_WORKER_UPGRADE_COSTS[idx];
}

export function calculateStorageDepotMaxWorkers(building: { storageWorkerLevel?: number }): number {
  const lvl = Math.min(STORAGE_WORKER_UPGRADE_COSTS.length, Math.max(0, building.storageWorkerLevel || 0));
  return STORAGE_BASE_WORKERS + lvl;
}

export function getStorageTierUpgradeCost(currentTier: number): number {
  const idx = Math.max(0, Math.min(STORAGE_TIER_UPGRADE_COSTS.length - 1, Math.floor(currentTier)));
  return STORAGE_TIER_UPGRADE_COSTS[idx];
}

export function calculateStorageDepotWaveUpkeep(building: { storageTierLevel?: number }): number {
  const tier = Math.min(STORAGE_MAX_TIER, Math.max(0, building.storageTierLevel || 0));
  return STORAGE_TIER_WAVE_UPKEEP[tier] || 0;
}

export function getStorageDepotEffectiveTier(building: {
  storageTierLevel?: number;
  storageUpkeepPaused?: boolean;
}): number {
  const tier = Math.min(STORAGE_MAX_TIER, Math.max(0, building.storageTierLevel || 0));
  if (tier > STORAGE_FREE_UPKEEP_TIER && building.storageUpkeepPaused) {
    return STORAGE_FREE_UPKEEP_TIER;
  }
  return tier;
}

export function calculateStorageDepotCapacity(building: {
  storageTierLevel?: number;
  storageUpkeepPaused?: boolean;
}): number {
  return STORAGE_BASE_CAPACITY + getStorageDepotEffectiveTier(building) * STORAGE_TIER_STEP;
}

export function calculateColonyFoodCap(
  buildings: Array<{
    type: BuildingType;
    team?: string;
    hp?: number;
    storageTierLevel?: number;
    storageUpkeepPaused?: boolean;
  }>,
  team?: string
): number {
  let total = 0;
  let depotCount = 0;
  for (const b of buildings) {
    if (b.type !== 'storage_depot') continue;
    if (b.hp !== undefined && b.hp <= 0) continue;
    if (team && b.team && b.team !== team) continue;
    depotCount++;
    total += calculateStorageDepotCapacity(b);
  }
  return depotCount > 0 ? total : BASE_NO_DEPOT_FOOD_CAP;
}

// ============================================================
// SUPPORT BASTION (BASTION DE SOUTIEN) CONSTANTS & PURE MATH
// ============================================================
export const SUPPORT_BASE_MITIGATION = 0.10; // 10%
export const SUPPORT_MITIGATION_STEP = 0.10; // +10% per tier up to 70%
export const SUPPORT_MAX_MITIGATION_LEVEL = 6;
export const SUPPORT_MITIGATION_UPGRADE_COSTS = [500, 900, 1400, 2100, 3000, 4200] as const;

export const SUPPORT_BASE_LINKS = 2;
export const SUPPORT_MAX_LINKS = 4;
export const SUPPORT_LINK_UPGRADE_COSTS = [200, 500] as const;

export const SUPPORT_SUPPLIER_CAPACITY = 40;
export const SUPPORT_BASE_INTERNAL_FOOD_CAP = 600;
export const SUPPORT_INTERNAL_FOOD_CAP_PER_TIER = 100;
export const SUPPORT_FOOD_PER_BLOCKED_DAMAGE = 0.2; // 1 food consumed per 5 damage blocked

export function getSupportMitigationUpgradeCost(currentLevel: number): number {
  const idx = Math.max(0, Math.min(SUPPORT_MITIGATION_UPGRADE_COSTS.length - 1, Math.floor(currentLevel)));
  return SUPPORT_MITIGATION_UPGRADE_COSTS[idx];
}

export function calculateSupportMitigationRatio(building: { supportMitigationLevel?: number }): number {
  const lvl = Math.min(SUPPORT_MAX_MITIGATION_LEVEL, Math.max(0, building.supportMitigationLevel || 0));
  return Math.round((SUPPORT_BASE_MITIGATION + lvl * SUPPORT_MITIGATION_STEP) * 100) / 100;
}

export function getSupportLinkUpgradeCost(currentLevel: number): number {
  const idx = Math.max(0, Math.min(SUPPORT_LINK_UPGRADE_COSTS.length - 1, Math.floor(currentLevel)));
  return SUPPORT_LINK_UPGRADE_COSTS[idx];
}

export function calculateSupportMaxLinks(building: { supportLinkLevel?: number }): number {
  const lvl = Math.min(SUPPORT_LINK_UPGRADE_COSTS.length, Math.max(0, building.supportLinkLevel || 0));
  return SUPPORT_BASE_LINKS + lvl;
}

export function calculateSupportInternalFoodCap(building: { supportMitigationLevel?: number }): number {
  const lvl = Math.min(SUPPORT_MAX_MITIGATION_LEVEL, Math.max(0, building.supportMitigationLevel || 0));
  return SUPPORT_BASE_INTERNAL_FOOD_CAP + lvl * SUPPORT_INTERNAL_FOOD_CAP_PER_TIER;
}

/**
 * Checks if two grid buildings are strictly within 1 tile (adjacent, including diagonals).
 * Works for multi-tile footprints (1x1, 2x1, 2x2).
 */
export function areBuildingsAdjacentOneTile(
  a: { gridX: number; gridY: number; tileWidth: number; tileHeight: number },
  b: { gridX: number; gridY: number; tileWidth: number; tileHeight: number }
): boolean {
  const aMinX = a.gridX;
  const aMaxX = a.gridX + a.tileWidth - 1;
  const aMinY = a.gridY;
  const aMaxY = a.gridY + a.tileHeight - 1;

  const bMinX = b.gridX;
  const bMaxX = b.gridX + b.tileWidth - 1;
  const bMinY = b.gridY;
  const bMaxY = b.gridY + b.tileHeight - 1;

  const dx = Math.max(0, aMinX - bMaxX, bMinX - aMaxX);
  const dy = Math.max(0, aMinY - bMaxY, bMinY - aMaxY);
  const chebyshevDist = Math.max(dx, dy);
  return chebyshevDist <= 1;
}

/**
 * Computes damage after a linked Support Bastion absorbs incoming damage using its internalFood.
 * If internalFood is 0, no mitigation applies.
 */
export function applySupportDamageMitigation(
  incomingDamage: number,
  supportBuilding: { supportMitigationLevel?: number; internalFood?: number } | null | undefined
): { finalDamage: number; blockedDamage: number; foodConsumed: number; remainingInternalFood: number } {
  const safeDamage = Math.max(0, incomingDamage);
  const availableFood = Math.max(0, supportBuilding?.internalFood || 0);
  if (!supportBuilding || availableFood <= 0 || safeDamage <= 0) {
    return {
      finalDamage: safeDamage,
      blockedDamage: 0,
      foodConsumed: 0,
      remainingInternalFood: availableFood,
    };
  }

  const ratio = calculateSupportMitigationRatio(supportBuilding);
  const desiredBlocked = safeDamage * ratio;
  const maxBlockable = availableFood / SUPPORT_FOOD_PER_BLOCKED_DAMAGE;
  const blockedDamage = Math.min(desiredBlocked, maxBlockable);
  const foodConsumed = blockedDamage * SUPPORT_FOOD_PER_BLOCKED_DAMAGE;
  const remainingInternalFood = Math.max(0, availableFood - foodConsumed);
  const finalDamage = Math.max(0, safeDamage - blockedDamage);

  return {
    finalDamage,
    blockedDamage,
    foodConsumed,
    remainingInternalFood,
  };
}

/**
 * Calculates current maximum population based on military buildings
 * Base: 15, max: 100
 */
export function calculateMaxPopulation(buildings: Array<{ type: BuildingType }>): number {
  let bonus = 0;
  for (const b of buildings) {
    if (b.type === 'soldier_chamber') bonus += 15;
    else if (b.type === 'spitter_den') bonus += 15;
    else if (b.type === 'titan_chamber') bonus += 20;
  }
  return Math.min(100, 15 + bonus);
}

/**
 * Checks if a military caste is unlocked by constructed buildings
 */
export function isCasteUnlocked(caste: AntCaste, buildings: Array<{ type: BuildingType }>): boolean {
  if (caste === 'worker' || caste === 'queen') return true;
  if (caste === 'soldier') return buildings.some((b) => b.type === 'soldier_chamber');
  if (caste === 'spitter') return buildings.some((b) => b.type === 'spitter_den');
  if (caste === 'titan') return buildings.some((b) => b.type === 'titan_chamber');
  return false;
}

export const MAX_RESEARCH_QUEUE = 3;
export const DEFENSE_SLOW_UPGRADE_COST = 70;

export function createDefaultUpgrades(): UpgradesState {
  return {
    meleeDamageLevel: 0,
    globalArmorLevel: 0,
    unitRegenLevel: 0,
    queenEnergyRegenLevel: 0,
    soldierSpeedLevel: 0,
    spitterDamageLevel: 0,
    titanHpLevel: 0,
  };
}

/**
 * Progressive research duration in seconds:
 * Level 1 = 50s, Level 2 = 70s, Level 3 = 90s, Level 4 = 110s (+20s per level)
 */
export function getResearchDuration(targetLevel: number): number {
  const clamped = Math.max(1, Math.floor(targetLevel));
  return 50 + (clamped - 1) * 20;
}

/**
 * Validates whether an upgrade can be appended to a research queue:
 * - Queue length strictly < MAX_RESEARCH_QUEUE (3)
 * - Cannot queue an upgrade that is already active or waiting in the queue (no stacking levels)
 * - Current level must be below maxLevel
 * - Colony food must cover costFood
 */
export function canQueueResearch(
  queue: ResearchQueueItem[],
  upgradeId: QueenUpgradeId | BuildingUpgradeId,
  currentLevel: number,
  maxLevel: number,
  food: number,
  costFood: number
): { ok: boolean; reason?: string } {
  if (currentLevel >= maxLevel) {
    return { ok: false, reason: 'Niveau maximum atteint.' };
  }
  if (queue.some((item) => item.upgradeId === upgradeId)) {
    return { ok: false, reason: 'Déjà en cours ou en file d’attente.' };
  }
  if (queue.length >= MAX_RESEARCH_QUEUE) {
    return { ok: false, reason: `File d’attente pleine (${MAX_RESEARCH_QUEUE} max).` };
  }
  if (food < costFood) {
    return { ok: false, reason: `Nourriture insuffisante (${Math.floor(food)}/${costFood} N).` };
  }
  return { ok: true };
}

export interface TurretUpgradeLevels {
  turretDamageLevel?: number;
  turretRangeLevel?: number;
  turretRegenLevel?: number;
  turretHpLevel?: number;
}

export function calculateBuildingRegenPerSec(levels: {
  buildingRegenLevel?: number;
  turretRegenLevel?: number;
}): number {
  const lvl = Math.max(levels.buildingRegenLevel || 0, levels.turretRegenLevel || 0);
  return lvl * 4;
}

/**
 * Per-turret local stats calculation
 */
export function calculateTurretStats(levels: TurretUpgradeLevels & { buildingRegenLevel?: number }): {
  damage: number;
  range: number;
  maxHp: number;
  regenPerSec: number;
} {
  return {
    damage: 22 + (levels.turretDamageLevel || 0) * 8,
    range: 220 + (levels.turretRangeLevel || 0) * 40,
    maxHp: 350 + (levels.turretHpLevel || 0) * 100,
    regenPerSec: calculateBuildingRegenPerSec(levels),
  };
}

export type UpgradeCategory = 'general' | 'specialized' | 'turret' | 'building';

export interface QueenUpgradeConfig {
  id: QueenUpgradeId;
  category: 'general' | 'specialized';
  shortName: string;
  name: string;
  description: string;
  maxLevel: number;
  baseCostFood: number;
  costMultiplier: number;
}

export interface TurretUpgradeConfig {
  id: TurretUpgradeId;
  shortName: string;
  name: string;
  description: string;
  maxLevel: number;
  baseCostFood: number;
  costMultiplier: number;
}

export interface BuildingRegenUpgradeConfig {
  id: 'buildingRegenLevel';
  shortName: string;
  name: string;
  description: string;
  maxLevel: number;
  baseCostFood: number;
  costMultiplier: number;
}

export const DEFENSE_GUARD_MAX_UPGRADE_LEVEL = 2;
export const DEFENSE_NEST_BASE_GUARDS = 2;

export interface DefenseGuardUpgradeConfig {
  id: 'defenseGuardLevel';
  shortName: string;
  name: string;
  description: string;
  maxLevel: number;
  baseCostFood: number;
  costMultiplier: number;
}

export const DEFENSE_GUARD_UPGRADE_CONFIG: DefenseGuardUpgradeConfig = {
  id: 'defenseGuardLevel',
  shortName: 'Gardes',
  name: 'Garnison Défensive',
  description:
    'Amélioration personnelle : +1 garde généré par CE Nid Défensif par niveau (2 de base → 5 gardes au niv. 3). Les gardes morts sont automatiquement régénérés.',
  maxLevel: 3,
  baseCostFood: 65,
  costMultiplier: 1.5,
};

export function calculateDefenseNestMaxGuards(building: { defenseGuardLevel?: number }): number {
  const lvl = Math.min(DEFENSE_GUARD_UPGRADE_CONFIG.maxLevel, Math.max(0, building.defenseGuardLevel || 0));
  return DEFENSE_NEST_BASE_GUARDS + lvl;
}

export const BUILDING_REGEN_UPGRADE_CONFIG: BuildingRegenUpgradeConfig = {
  id: 'buildingRegenLevel',
  shortName: 'Régén.',
  name: 'Auto-Réparation',
  description: 'Amélioration personnelle : régénère +4 PV/sec par niveau sur CE bâtiment uniquement (2 niv. max).',
  maxLevel: 2,
  baseCostFood: 70,
  costMultiplier: 1.6,
};

export const QUEEN_UPGRADE_CONFIGS: QueenUpgradeConfig[] = [
  // GÉNÉRALES (Colonie)
  {
    id: 'meleeDamageLevel',
    category: 'general',
    shortName: 'Dégâts',
    name: 'Dégâts de Mêlée',
    description:
      'Augmente les dégâts de la Reine (et rochers), Ouvrières, Soldats, Titans et Gardes défensifs (bridés niv. 2 max).',
    maxLevel: 4,
    baseCostFood: 50,
    costMultiplier: 1.5,
  },
  {
    id: 'globalArmorLevel',
    category: 'general',
    shortName: 'Armure',
    name: 'Armure Générale',
    description:
      'Réduit les dégâts subis par toutes les unités de la colonie (~12% par niveau ; Gardes défensifs bridés niv. 2 max).',
    maxLevel: 4,
    baseCostFood: 55,
    costMultiplier: 1.5,
  },
  {
    id: 'unitRegenLevel',
    category: 'general',
    shortName: 'Régén.',
    name: 'Régénération Vitale',
    description: 'Toutes les unités régénèrent passivement leurs PV chaque seconde.',
    maxLevel: 3,
    baseCostFood: 65,
    costMultiplier: 1.6,
  },
  {
    id: 'queenEnergyRegenLevel',
    category: 'general',
    shortName: 'Énergie',
    name: 'Énergie Royale',
    description: 'Accélère la régénération d’énergie de la Reine (+1 ÉN/sec par niveau).',
    maxLevel: 4,
    baseCostFood: 50,
    costMultiplier: 1.5,
  },
  // SPÉCIALISÉES
  {
    id: 'soldierSpeedLevel',
    category: 'specialized',
    shortName: 'Vit. Sold.',
    name: 'Vitesse Soldats',
    description: 'Augmente de +25% la vitesse de déplacement des Soldats uniquement.',
    maxLevel: 1,
    baseCostFood: 60,
    costMultiplier: 1.0,
  },
  {
    id: 'spitterDamageLevel',
    category: 'specialized',
    shortName: 'Acide',
    name: 'Dégâts d’Acide',
    description: 'Augmente de +8 les dégâts d’acide des Cracheurs (ne bénéficient pas des dégâts de mêlée).',
    maxLevel: 4,
    baseCostFood: 55,
    costMultiplier: 1.5,
  },
  {
    id: 'titanHpLevel',
    category: 'specialized',
    shortName: 'PV Titan',
    name: 'Masse Titan',
    description: 'Augmente de +150 les PV max des Titans par niveau (+300 PV max).',
    maxLevel: 2,
    baseCostFood: 85,
    costMultiplier: 1.6,
  },
];

export const UPGRADE_CONFIGS = QUEEN_UPGRADE_CONFIGS;

export const TURRET_UPGRADE_CONFIGS: TurretUpgradeConfig[] = [
  {
    id: 'turretDamageLevel',
    shortName: 'Dégâts',
    name: 'Épines Renforcées',
    description: 'Augmente les dégâts de CETTE tourelle de +8 par niveau. Désactive le tir pendant la recherche.',
    maxLevel: 4,
    baseCostFood: 60,
    costMultiplier: 1.5,
  },
  {
    id: 'turretRangeLevel',
    shortName: 'Portée',
    name: 'Portée Optique',
    description: 'Augmente la portée de CETTE tourelle de +40 px par niveau. Désactive le tir pendant la recherche.',
    maxLevel: 3,
    baseCostFood: 65,
    costMultiplier: 1.5,
  },
  {
    id: 'turretRegenLevel',
    shortName: 'Régén.',
    name: 'Auto-Réparation',
    description: 'Permet à CETTE tourelle de récupérer +4 PV/sec par niveau (2 niv. max). Désactive le tir pendant la recherche.',
    maxLevel: 2,
    baseCostFood: 70,
    costMultiplier: 1.6,
  },
  {
    id: 'turretHpLevel',
    shortName: 'PV',
    name: 'Blindage Tourelle',
    description: 'Augmente les PV max de CETTE tourelle de +100 par niveau. Désactive le tir pendant la recherche.',
    maxLevel: 4,
    baseCostFood: 55,
    costMultiplier: 1.5,
  },
];

export function getUpgradeCost(
  upgrade: { baseCostFood: number; costMultiplier: number },
  currentLevel: number
): { food: number } {
  const multiplier = Math.pow(upgrade.costMultiplier, currentLevel);
  return {
    food: Math.round(upgrade.baseCostFood * multiplier),
  };
}

export function calculateAntDamage(caste: AntCaste, upgrades: UpgradesState): number {
  const baseDamage = CASTE_CONFIGS[caste].damage;
  const meleeLvl = upgrades.meleeDamageLevel || 0;
  if (caste === 'queen') {
    return baseDamage + meleeLvl * 15;
  }
  if (caste === 'worker') {
    return baseDamage + meleeLvl * 3;
  }
  if (caste === 'soldier') {
    return baseDamage + meleeLvl * 6;
  }
  if (caste === 'titan') {
    return baseDamage + meleeLvl * 14;
  }
  if (caste === 'temp_guard') {
    const cappedLvl = Math.min(DEFENSE_GUARD_MAX_UPGRADE_LEVEL, meleeLvl);
    return baseDamage + cappedLvl * 4;
  }
  if (caste === 'spitter') {
    return baseDamage + (upgrades.spitterDamageLevel || 0) * 8;
  }
  return baseDamage;
}

export function calculateAntMaxHp(
  caste: AntCaste,
  upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  if (caste === 'titan') {
    const titanBase = queenType === 'fire' ? 260 : 360;
    return titanBase + (upgrades.titanHpLevel || 0) * 150;
  }
  return CASTE_CONFIGS[caste].maxHp;
}

export function calculateAntRange(
  caste: AntCaste,
  _upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  if (caste === 'titan' && queenType === 'fire') {
    return 260;
  }
  return CASTE_CONFIGS[caste].range;
}

export function calculateAntAttackCooldown(
  caste: AntCaste,
  _upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  if (caste === 'titan' && queenType === 'fire') {
    return 1.5;
  }
  return CASTE_CONFIGS[caste].attackCooldown;
}

// ---------------------------------------------------------------------------
// SPITTER -> HEAVY ARTILLERY SPITTER ("CRACHEUR LOURD / ARTILLEUR LOURD") MORPH
// ---------------------------------------------------------------------------
export const HEAVY_SPITTER_MORPH_COST = 80;
export const HEAVY_SPITTER_MORPH_DURATION = 4.0;
export const HEAVY_SPITTER_HP_BONUS = 75;
export const HEAVY_SPITTER_RANGE_BONUS = 75;
export const HEAVY_SPITTER_DAMAGE_MULTIPLIER = 1.7;
export const HEAVY_SPITTER_COOLDOWN = 1.5;
export const HEAVY_SPITTER_SPEED_MULTIPLIER = 0.84;
export const HEAVY_SPITTER_SPLASH_RADIUS = 62;
export const HEAVY_SPITTER_SPLASH_RATIO = 0.45;

export interface SpitterResolvedStats {
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  attackCooldown: number;
}

export function calculateSpitterStats(
  form: 'base' | 'heavy',
  upgrades: UpgradesState
): SpitterResolvedStats {
  const baseCfg = CASTE_CONFIGS.spitter;
  const baseDmg = calculateAntDamage('spitter', upgrades);
  if (form === 'heavy') {
    return {
      maxHp: baseCfg.maxHp + HEAVY_SPITTER_HP_BONUS,
      damage: Math.round(baseDmg * HEAVY_SPITTER_DAMAGE_MULTIPLIER),
      range: baseCfg.range + HEAVY_SPITTER_RANGE_BONUS,
      speed: Math.round(baseCfg.speed * HEAVY_SPITTER_SPEED_MULTIPLIER),
      attackCooldown: HEAVY_SPITTER_COOLDOWN,
    };
  }
  return {
    maxHp: baseCfg.maxHp,
    damage: baseDmg,
    range: baseCfg.range,
    speed: baseCfg.speed,
    attackCooldown: baseCfg.attackCooldown,
  };
}

export function canMorphSpitterToHeavy(
  ant: { caste: AntCaste; hp: number; spitterForm?: 'base' | 'heavy'; isMorphing?: boolean },
  availableFood: number
): { canMorph: boolean; reason?: string } {
  if (ant.caste !== 'spitter') {
    return { canMorph: false, reason: 'Seul un Cracheur peut muter en Artilleur Lourd.' };
  }
  if (ant.hp <= 0) {
    return { canMorph: false, reason: 'Unité hors combat.' };
  }
  if (ant.spitterForm === 'heavy') {
    return { canMorph: false, reason: 'Déjà muté en Artilleur Lourd.' };
  }
  if (ant.isMorphing) {
    return { canMorph: false, reason: 'Mutation en cours...' };
  }
  if (availableFood < HEAVY_SPITTER_MORPH_COST) {
    return {
      canMorph: false,
      reason: `Nourriture insuffisante (${Math.floor(availableFood)}/${HEAVY_SPITTER_MORPH_COST} N)`,
    };
  }
  return { canMorph: true };
}

export function calculateWorkerHarvestYield(baseAmount: number, _upgrades?: UpgradesState): number {
  return Math.max(1, Math.round(baseAmount));
}

export function calculateFireTitanDamage(upgrades: UpgradesState): number {
  return Math.round(calculateAntDamage('titan', upgrades) * 1.15);
}

export function calculateProjectileDamageAfterArmor(rawDamage: number, enemyArmor: number = 0): number {
  return Math.max(1, Math.round(rawDamage - enemyArmor * 0.5));
}

export function calculateAntSpeed(
  caste: AntCaste,
  upgrades: UpgradesState,
  isOnMucus: boolean = false
): number {
  const baseSpeed = CASTE_CONFIGS[caste].speed;
  if (caste === 'queen' && isOnMucus) {
    return Math.round(baseSpeed * QUEEN_MUCUS_SPEED_MULTIPLIER);
  }
  if (caste === 'soldier' && (upgrades.soldierSpeedLevel || 0) > 0) {
    return Math.round(baseSpeed * 1.25);
  }
  return baseSpeed;
}

/**
 * Castes allowed to break burrow dirt/rock walls via Break Wall mode.
 */
export function canCasteBreakWall(caste: AntCaste): boolean {
  return caste === 'queen' || caste === 'soldier' || caste === 'worker';
}

/**
 * Continuous wall-breaking DPS (scales with colony melee damage upgrades for Soldiers, Workers,
 * and the Queen whenever she is NOT using her 20-energy instant-mining mode).
 */
export function calculateWallBreakDps(caste: AntCaste, upgrades: UpgradesState): number {
  if (!canCasteBreakWall(caste)) return 0;
  return calculateAntDamage(caste, upgrades);
}

/**
 * Shortest Euclidean distance from point (x, y) to the axis-aligned wall tile box [tileX..tileX+tileSize].
 */
export function distanceToTileBox(
  x: number,
  y: number,
  tileX: number,
  tileY: number,
  tileSize: number = 60
): number {
  const closestX = Math.max(tileX, Math.min(x, tileX + tileSize));
  const closestY = Math.max(tileY, Math.min(y, tileY + tileSize));
  return Math.hypot(x - closestX, y - closestY);
}

/**
 * Returns true as soon as the unit touches the wall tile from ANY direction — cardinal OR diagonal corner.
 */
export function isWithinWallBreakReach(
  antX: number,
  antY: number,
  antRadius: number,
  tileX: number,
  tileY: number,
  tileSize: number = 60
): boolean {
  const isCardinalFace =
    (antX >= tileX && antX <= tileX + tileSize) ||
    (antY >= tileY && antY <= tileY + tileSize);
  const maxReach = isCardinalFace
    ? antRadius >= 22
      ? 24
      : antRadius + 5
    : antRadius + 6;
  return distanceToTileBox(antX, antY, tileX, tileY, tileSize) <= maxReach;
}

export function getArmorReductionPercent(globalArmorLevel: number): number {
  if (globalArmorLevel <= 0) return 0;
  return Math.round((1 - Math.pow(0.88, globalArmorLevel)) * 100);
}

export function calculateIncomingDamage(rawDamage: number, caste: AntCaste, upgrades: UpgradesState): number {
  const rawArmorLvl = upgrades.globalArmorLevel || 0;
  const armorLvl =
    caste === 'temp_guard'
      ? Math.min(DEFENSE_GUARD_MAX_UPGRADE_LEVEL, rawArmorLvl)
      : rawArmorLvl;
  const reduction = Math.pow(0.88, armorLvl);
  return Math.max(1, Math.round(rawDamage * reduction));
}

export function calculateUnitRegenPerSec(caste: AntCaste, upgrades: UpgradesState): number {
  const lvl = upgrades.unitRegenLevel || 0;
  if (lvl <= 0) return 0;
  if (caste === 'queen') return lvl * 4;
  if (caste === 'titan') return lvl * 3;
  return lvl * 1.5;
}

export function calculateQueenEnergyRegen(upgrades: UpgradesState): number {
  return (1 / 3) + (upgrades.queenEnergyRegenLevel || 0) * 1.0;
}

export function canQueenInstantBreak(currentEnergy: number): boolean {
  return currentEnergy >= 20;
}

export function canHatchAnt(
  caste: AntCaste,
  resources: ColonyResources,
  buildings: Array<{ type: BuildingType }>
): { canHatch: boolean; reason?: string } {
  const config = CASTE_CONFIGS[caste];
  if (resources.larvae < 1) {
    return { canHatch: false, reason: 'Aucune larve disponible (attendez la ponte de la Reine) !' };
  }
  if (resources.population >= resources.maxPopulation) {
    return { canHatch: false, reason: 'Capacité de population maximale atteinte (construisez des casernes) !' };
  }
  if (resources.food < config.foodCost) {
    return { canHatch: false, reason: `Nourriture insuffisante (${resources.food}/${config.foodCost})` };
  }
  if (!isCasteUnlocked(caste, buildings)) {
    if (caste === 'soldier') return { canHatch: false, reason: 'Nécessite une Caserne de Soldats !' };
    if (caste === 'spitter') return { canHatch: false, reason: 'Nécessite un Repaire de Cracheurs !' };
    if (caste === 'titan') return { canHatch: false, reason: 'Nécessite une Chambre des Titans !' };
  }
  return { canHatch: true };
}

/**
 * Checks placement on grid supporting multi-tile dimensions (1x1, 2x1, 2x2)
 */
export function canPlaceBuildingOnGrid(
  type: BuildingType,
  col: number,
  row: number,
  resources: ColonyResources,
  getTile: (c: number, r: number) => { blocked: boolean; hasMucus: boolean } | null | undefined,
  existingBuildings: Array<{ gridX: number; gridY: number; tileWidth: number; tileHeight: number }>,
  options?: { existingStorageCount?: number; existingHarvesterCount?: number }
): { canPlace: boolean; reason?: string } {
  const config = BUILDING_CONFIGS[type];
  if (!config) return { canPlace: false, reason: 'Bâtiment inconnu.' };

  if (type === 'storage_depot') {
    const count = options?.existingStorageCount ?? 0;
    if (count >= STORAGE_DEPOT_MAX_COUNT) {
      return {
        canPlace: false,
        reason: `Maximum ${STORAGE_DEPOT_MAX_COUNT} Greniers de Stockage autorisés !`,
      };
    }
  }

  if (type === 'harvester') {
    const count = options?.existingHarvesterCount ?? 0;
    if (count >= HARVESTER_MAX_COUNT) {
      return {
        canPlace: false,
        reason: `Maximum ${HARVESTER_MAX_COUNT} Forager Nests autorisés !`,
      };
    }
  }

  const effectiveCost = getBuildingDynamicCost(type, options?.existingStorageCount ?? 0);
  if (resources.food < effectiveCost) {
    return { canPlace: false, reason: `Nourriture insuffisante (${Math.floor(resources.food)}/${effectiveCost})` };
  }

  const { tileWidth, tileHeight } = config;

  for (let r = 0; r < tileHeight; r++) {
    for (let c = 0; c < tileWidth; c++) {
      const tileCol = col + c;
      const tileRow = row + r;
      const tile = getTile(tileCol, tileRow);

      if (!tile) {
        return { canPlace: false, reason: 'Emplacement hors de la carte.' };
      }
      if (tile.blocked) {
        return { canPlace: false, reason: 'Impossible de construire sur un mur ! Creusez d’abord.' };
      }
      // Mucus Spreader can be placed on clear ground to generate mucus!
      if (type !== 'mucus_spreader' && !tile.hasMucus) {
        return { canPlace: false, reason: 'Ce bâtiment doit être posé sur du mucus dans le terrier !' };
      }
    }
  }

  // Check overlap with existing buildings
  for (const eb of existingBuildings) {
    const overlapsX = col < eb.gridX + eb.tileWidth && col + tileWidth > eb.gridX;
    const overlapsY = row < eb.gridY + eb.tileHeight && row + tileHeight > eb.gridY;
    if (overlapsX && overlapsY) {
      return { canPlace: false, reason: 'Emplacement déjà occupé par un autre bâtiment !' };
    }
  }

  return { canPlace: true };
}

/**
 * Legacy single-tile placement check for backwards compatibility
 */
export function canPlaceBuilding(
  type: BuildingType,
  resources: ColonyResources,
  tile: { blocked: boolean; hasMucus: boolean } | null
): { canPlace: boolean; reason?: string } {
  if (!tile) return { canPlace: false, reason: 'Emplacement invalide.' };
  if (tile.blocked) return { canPlace: false, reason: 'Impossible de construire sur un mur !' };
  if (type !== 'mucus_spreader' && !tile.hasMucus) {
    return { canPlace: false, reason: 'Un bâtiment doit être posé sur du mucus dans le terrier !' };
  }
  const config = BUILDING_CONFIGS[type];
  if (resources.food < config.costFood) {
    return { canPlace: false, reason: `Nourriture insuffisante (${resources.food}/${config.costFood})` };
  }
  return { canPlace: true };
}

export function calculateEnemyEffectiveSpeed(baseSpeed: number, isSlowed: boolean): number {
  return isSlowed ? Math.round(baseSpeed * 0.55) : baseSpeed;
}

export interface EnemyConfig {
  type: EnemyType;
  name: string;
  maxHp: number;
  speed: number;
  damage: number;
  range: number;
  attackCooldown: number;
  radius: number;
  bountyFood: number;
  armor: number;
  isRanged?: boolean;
  visionRange: number; // Champ de vision pour détecter unités et bâtiments
}

export const ENEMY_CONFIGS: Record<EnemyType, EnemyConfig> = {
  termite: {
    type: 'termite',
    name: 'Termite Pillarde',
    maxHp: 50,
    speed: 90,
    damage: 10,
    range: 22,
    attackCooldown: 0.8,
    radius: 10,
    bountyFood: 15,
    armor: 1,
    visionRange: 220,
  },
  spider: {
    type: 'spider',
    name: 'Araignée Loup Rôdeuse',
    maxHp: 95,
    speed: 110,
    damage: 20,
    range: 26,
    attackCooldown: 1.1,
    radius: 14,
    bountyFood: 30,
    armor: 2,
    visionRange: 250,
  },
  centipede: {
    type: 'centipede',
    name: 'Scolopendre Venimeuse',
    maxHp: 160,
    speed: 85,
    damage: 28,
    range: 30,
    attackCooldown: 1.3,
    radius: 18,
    bountyFood: 55,
    armor: 3,
    visionRange: 240,
  },
  spitter_bug: {
    type: 'spitter_bug',
    name: 'Scarabée Bombarde (Cracheur)',
    maxHp: 90,
    speed: 75,
    damage: 16,
    range: 175,
    attackCooldown: 1.5,
    radius: 13,
    bountyFood: 35,
    armor: 1,
    isRanged: true,
    visionRange: 280,
  },
  beetle_boss: {
    type: 'beetle_boss',
    name: 'Scarabée Rhinocéros Blindé (Mini-Boss)',
    maxHp: 650,
    speed: 65,
    damage: 42,
    range: 36,
    attackCooldown: 1.4,
    radius: 28,
    bountyFood: 180,
    armor: 7,
    visionRange: 320,
  },
  mantis_boss: {
    type: 'mantis_boss',
    name: 'Mante Religieuse Émeraude (Boss)',
    maxHp: 850,
    speed: 92,
    damage: 50,
    range: 45,
    attackCooldown: 1.05,
    radius: 32,
    bountyFood: 250,
    armor: 5,
    visionRange: 340,
  },
  termite_queen: {
    type: 'termite_queen',
    name: 'Reine Termite Souterraine (Boss Suprême)',
    maxHp: 1450,
    speed: 40,
    damage: 65,
    range: 50,
    attackCooldown: 1.6,
    radius: 40,
    bountyFood: 400,
    armor: 9,
    visionRange: 360,
  },
};

export interface WaveSpawnItem {
  type: EnemyType;
  count: number;
}

/**
 * Wave generator scaling smoothly with wave number
 * Guaranteed formidable boss every 5 waves (wave 5, 10, 15, 20, 25...)
 */
export function generateWaveEnemies(waveNumber: number): WaveSpawnItem[] {
  const spawns: WaveSpawnItem[] = [];

  if (waveNumber === 1) {
    spawns.push({ type: 'termite', count: 4 });
  } else if (waveNumber === 2) {
    spawns.push({ type: 'termite', count: 5 });
    spawns.push({ type: 'spitter_bug', count: 2 });
  } else if (waveNumber === 3) {
    spawns.push({ type: 'termite', count: 7 });
    spawns.push({ type: 'spider', count: 3 });
  } else if (waveNumber === 4) {
    spawns.push({ type: 'termite', count: 8 });
    spawns.push({ type: 'spitter_bug', count: 3 });
    spawns.push({ type: 'centipede', count: 2 });
  } else if (waveNumber === 5) {
    // Wave 5 BOSS
    spawns.push({ type: 'mantis_boss', count: 1 });
    spawns.push({ type: 'spitter_bug', count: 3 });
    spawns.push({ type: 'termite', count: 6 });
  } else if (waveNumber === 6) {
    spawns.push({ type: 'spider', count: 5 });
    spawns.push({ type: 'spitter_bug', count: 4 });
    spawns.push({ type: 'centipede', count: 3 });
  } else if (waveNumber === 7) {
    spawns.push({ type: 'termite', count: 12 });
    spawns.push({ type: 'spider', count: 6 });
    spawns.push({ type: 'spitter_bug', count: 4 });
  } else if (waveNumber === 8) {
    spawns.push({ type: 'beetle_boss', count: 1 });
    spawns.push({ type: 'centipede', count: 4 });
    spawns.push({ type: 'spitter_bug', count: 5 });
  } else if (waveNumber === 9) {
    spawns.push({ type: 'spider', count: 9 });
    spawns.push({ type: 'termite', count: 16 });
    spawns.push({ type: 'spitter_bug', count: 6 });
  } else if (waveNumber === 10) {
    // Wave 10 BOSS
    spawns.push({ type: 'termite_queen', count: 1 });
    spawns.push({ type: 'mantis_boss', count: 1 });
    spawns.push({ type: 'spitter_bug', count: 6 });
    spawns.push({ type: 'termite', count: 12 });
  } else {
    // Endless mode: formidable boss every 5 waves (15, 20, 25, 30...)
    const tier = waveNumber - 10;
    spawns.push({ type: 'termite', count: 14 + tier * 3 });
    spawns.push({ type: 'spider', count: 8 + tier * 2 });
    spawns.push({ type: 'spitter_bug', count: 4 + tier * 2 });
    spawns.push({ type: 'centipede', count: 4 + Math.floor(tier * 1.5) });

    if (waveNumber % 5 === 0) {
      // Guaranteed major boss every 5 waves
      const bossTier = Math.floor(waveNumber / 5);
      if (bossTier % 3 === 0) {
        spawns.push({ type: 'termite_queen', count: 1 + Math.floor(bossTier / 6) });
        spawns.push({ type: 'mantis_boss', count: 1 });
      } else if (bossTier % 2 === 0) {
        spawns.push({ type: 'mantis_boss', count: 2 + Math.floor(bossTier / 8) });
      } else {
        spawns.push({ type: 'beetle_boss', count: 2 + Math.floor(bossTier / 6) });
        spawns.push({ type: 'mantis_boss', count: 1 });
      }
    } else {
      // Occasional mini-boss
      if (tier % 2 === 0) {
        spawns.push({ type: 'beetle_boss', count: 1 + Math.floor(tier / 4) });
      }
    }
  }

  return spawns;
}

export function calculateScore(stats: {
  enemiesDefeated: number;
  antsHatched: number;
  foodGathered: number;
  dirtExcavated: number;
  wavesCleared: number;
  queenSurvived: boolean;
}): number {
  let score = stats.enemiesDefeated * 120;
  score += stats.antsHatched * 40;
  score += stats.foodGathered * 2;
  score += stats.dirtExcavated * 15;
  score += stats.wavesCleared * 500;
  if (stats.queenSurvived) {
    score += 2500;
  }
  return score;
}

/**
 * Calculates the cost of purchasing an extra ant on a unit production building.
 * Starts at 60 food, then 70, then 80 (+10 each time), up to 10 purchases max.
 */
export function getBuildingAntUpgradeCost(purchasedCount: number): number {
  return 60 + Math.min(10, Math.max(0, purchasedCount)) * 10;
}

/**
 * Calculates respawn / production time for combat units based on upgrade level.
 */
export function calculateCombatRespawnTime(baseSeconds: number, speedLevel: number): number {
  const reduction = Math.min(0.7, (speedLevel || 0) * 0.25);
  return Math.max(2.5, baseSeconds * (1 - reduction));
}

