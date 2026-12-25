/**
 * Ant Colony - StarCraft II Arcade Sim
 * Pure Game Rules, Balancing Math & State Transitions
 * Single Resource Economy, Queen Energy, Multi-Tile Den Buildings, Turrets & Mucus Spreader
 */

import { AntCaste, UpgradesState, EnemyType, ColonyResources, BuildingType } from './types';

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
    description: 'Briseuse de roches (20 Énergie/bloc, max 250 Én). Ponds des larves.',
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
    costFood: 45,
    maxHp: 200,
    radius: 20,
    tileWidth: 1,
    tileHeight: 1,
    description: "Nid d'ouvrières de récolte. Les ouvriers y déposent leurs récoltes au nid le plus proche. Choix définitif : Récolte Furtive ou Siphon Passif (+2 N / 4s).",
  },
  defense_nest: {
    type: 'defense_nest',
    name: 'Nid Défensif',
    costFood: 65,
    maxHp: 300,
    radius: 22,
    tileWidth: 1,
    tileHeight: 1,
    description: 'Génère des gardes temporaires à 1 bloc qui défendent et attaquent. Ralentit les ennemis avec l’amélioration.',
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
};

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

/**
 * Turret stats calculation
 */
export function calculateTurretStats(upgrades: UpgradesState): {
  damage: number;
  range: number;
  maxHp: number;
  regenPerSec: number;
} {
  return {
    damage: 22 + (upgrades.turretDamageLevel || 0) * 8,
    range: 220 + (upgrades.turretRangeLevel || 0) * 40,
    maxHp: 350 + (upgrades.turretHpLevel || 0) * 100,
    regenPerSec: (upgrades.turretRegenLevel || 0) * 4,
  };
}

export type UpgradeCategory = 'queen' | 'worker' | 'soldier' | 'spitter' | 'titan' | 'turret' | 'defense';

export interface UpgradeConfig {
  id: keyof UpgradesState;
  category: UpgradeCategory;
  name: string;
  description: string;
  maxLevel: number;
  baseCostFood: number;
  costMultiplier: number;
}

export const UPGRADE_CONFIGS: UpgradeConfig[] = [
  // 👑 REINE
  {
    id: 'queenDamageLevel',
    category: 'queen',
    name: 'Mandibules Royales Écrasantes',
    description: 'Augmente les dégâts d’attaque de la Reine de +15 par niveau.',
    maxLevel: 4,
    baseCostFood: 50,
    costMultiplier: 1.5,
  },
  {
    id: 'queenHpLevel',
    category: 'queen',
    name: 'Carapace Royale Cuirassée',
    description: 'Augmente les PV max de la Reine de +200 par niveau.',
    maxLevel: 4,
    baseCostFood: 60,
    costMultiplier: 1.5,
  },
  {
    id: 'queenRegenLevel',
    category: 'queen',
    name: 'Régénération Vitale Royale',
    description: 'Permet à la Reine de régénérer passivement +4 PV/sec par niveau.',
    maxLevel: 3,
    baseCostFood: 75,
    costMultiplier: 1.6,
  },
  {
    id: 'diggingSpeedLevel',
    category: 'queen',
    name: 'Mandibules Foreuses',
    description: 'Augmente l’efficacité de creusage de la terre et de la roche pour toute la colonie.',
    maxLevel: 4,
    baseCostFood: 40,
    costMultiplier: 1.5,
  },
  {
    id: 'queenEnergyRegenLevel',
    category: 'queen',
    name: 'Métabolisme Énergétique Royal',
    description: 'Accélère la régénération d’énergie de la Reine (+1 énergie/sec par niveau) pour briser les murs instantanément.',
    maxLevel: 4,
    baseCostFood: 50,
    costMultiplier: 1.5,
  },

  // 🐜 OUVRIÈRE
  {
    id: 'workerSpeedLevel',
    category: 'worker',
    name: 'Pattes Véloces d’Ouvrière',
    description: 'Augmente la vitesse de déplacement des ouvrières de +15% par niveau.',
    maxLevel: 4,
    baseCostFood: 35,
    costMultiplier: 1.4,
  },
  {
    id: 'workerHarvestSpeedLevel',
    category: 'worker',
    name: 'Sacs d’Extraction Efficaces',
    description: 'Les ouvrières récoltent plus rapidement les ressources.',
    maxLevel: 3,
    baseCostFood: 45,
    costMultiplier: 1.5,
  },
  {
    id: 'workerArmorLevel',
    category: 'worker',
    name: 'Carapace d’Ouvrière Renforcée',
    description: 'Confère +15 PV et 1 point d’armure aux ouvrières.',
    maxLevel: 3,
    baseCostFood: 40,
    costMultiplier: 1.5,
  },

  // ⚔️ SOLDAT
  {
    id: 'soldierDamageLevel',
    category: 'soldier',
    name: 'Mandibules Tranchantes de Soldat',
    description: 'Augmente les dégâts de mêlée des soldats de +6 par niveau.',
    maxLevel: 4,
    baseCostFood: 45,
    costMultiplier: 1.5,
  },
  {
    id: 'soldierArmorLevel',
    category: 'soldier',
    name: 'Blindage Chitineux de Soldat',
    description: 'Augmente les PV des soldats (+35) et réduit les dégâts reçus.',
    maxLevel: 4,
    baseCostFood: 50,
    costMultiplier: 1.5,
  },
  {
    id: 'soldierAttackSpeedLevel',
    category: 'soldier',
    name: 'Frénésie Martiale',
    description: 'Augmente la vitesse d’attaque des soldats de +15% par niveau.',
    maxLevel: 3,
    baseCostFood: 55,
    costMultiplier: 1.6,
  },

  // 🧪 CRACHEUR (SPITTER)
  {
    id: 'spitterDamageLevel',
    category: 'spitter',
    name: 'Glandes d’Acide Corrosif',
    description: 'Augmente les dégâts d’acide de +8 par niveau.',
    maxLevel: 4,
    baseCostFood: 55,
    costMultiplier: 1.5,
  },
  {
    id: 'spitterRangeLevel',
    category: 'spitter',
    name: 'Siphon Haute Pression',
    description: 'Augmente la portée de tir des cracheuses de +25 pixels par niveau.',
    maxLevel: 3,
    baseCostFood: 60,
    costMultiplier: 1.6,
  },
  {
    id: 'spitterAttackSpeedLevel',
    category: 'spitter',
    name: 'Poches à Crachat Rapides',
    description: 'Réduit le temps de recharge des tirs d’acide de 15% par niveau.',
    maxLevel: 3,
    baseCostFood: 65,
    costMultiplier: 1.6,
  },

  // ⚡ VITESSE DE PRODUCTION COMBAT (SOLDATS & CRACHEURS)
  {
    id: 'combatProductionSpeedLevel',
    category: 'soldier',
    name: 'Incubation Accélérée des Troupes',
    description: 'Accélère l’entraînement et la réapparition des Soldats et Cracheuses (+30% par niveau).',
    maxLevel: 3,
    baseCostFood: 60,
    costMultiplier: 1.5,
  },

  // 🛡️ TITAN
  {
    id: 'titanHpLevel',
    category: 'titan',
    name: 'Masse Colossale de Titan',
    description: 'Augmente les PV max des Titans de +100 par niveau.',
    maxLevel: 4,
    baseCostFood: 75,
    costMultiplier: 1.6,
  },
  {
    id: 'titanDamageLevel',
    category: 'titan',
    name: 'Écrasement Sismique',
    description: 'Augmente les dégâts de zone et la puissance de frappe des Titans (+14 par niveau).',
    maxLevel: 4,
    baseCostFood: 70,
    costMultiplier: 1.6,
  },
  {
    id: 'titanArmorLevel',
    category: 'titan',
    name: 'Plaques de Cuirasse Titan',
    description: 'Augmente l’armure des Titans de +2 par niveau, réduisant drastiquement les dégâts reçus.',
    maxLevel: 3,
    baseCostFood: 80,
    costMultiplier: 1.6,
  },

  // 🏰 TOURELLE
  {
    id: 'turretDamageLevel',
    category: 'turret',
    name: 'Balistique d’Épines Renforcée',
    description: 'Augmente les dégâts des tourelles de +8 par niveau.',
    maxLevel: 4,
    baseCostFood: 60,
    costMultiplier: 1.5,
  },
  {
    id: 'turretRangeLevel',
    category: 'turret',
    name: 'Lentilles Bio-Sensorielles',
    description: 'Augmente la portée de détection et de tir des tourelles de +40 pixels par niveau.',
    maxLevel: 3,
    baseCostFood: 65,
    costMultiplier: 1.5,
  },
  {
    id: 'turretRegenLevel',
    category: 'turret',
    name: 'Biosynthèse Réparatrice de Tourelle',
    description: 'Permet aux tourelles d’auto-réparer +4 PV par seconde par niveau.',
    maxLevel: 3,
    baseCostFood: 70,
    costMultiplier: 1.6,
  },
  {
    id: 'turretHpLevel',
    category: 'turret',
    name: 'Blindage Vivant de Tourelle',
    description: 'Augmente les PV max des tourelles de +100 par niveau.',
    maxLevel: 4,
    baseCostFood: 55,
    costMultiplier: 1.5,
  },

  // 🕸️ DÉFENSE & MUCUS
  {
    id: 'defenseSlowUpgrade',
    category: 'defense',
    name: 'Bave de Mucus Ralentissante',
    description: 'Les Nids Défensifs émettent une aura de bave qui ralentit de 45% tous les ennemis proches !',
    maxLevel: 1,
    baseCostFood: 70,
    costMultiplier: 1.0,
  },
];

export function getUpgradeCost(upgrade: UpgradeConfig, currentLevel: number): { food: number } {
  const multiplier = Math.pow(upgrade.costMultiplier, currentLevel);
  return {
    food: Math.round(upgrade.baseCostFood * multiplier),
  };
}

export function calculateAntDamage(caste: AntCaste, upgrades: UpgradesState): number {
  const baseDamage = CASTE_CONFIGS[caste].damage;
  if (caste === 'queen') {
    return baseDamage + (upgrades.queenDamageLevel || 0) * 15;
  }
  if (caste === 'soldier') {
    return baseDamage + (upgrades.soldierDamageLevel || 0) * 6;
  }
  if (caste === 'spitter') {
    return baseDamage + (upgrades.spitterDamageLevel || 0) * 8;
  }
  if (caste === 'titan') {
    return baseDamage + (upgrades.titanDamageLevel || 0) * 14;
  }
  if (caste === 'temp_guard') {
    return baseDamage + (upgrades.soldierDamageLevel || 0) * 3;
  }
  return baseDamage;
}

export function calculateAntMaxHp(
  caste: AntCaste,
  upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  const baseHp = CASTE_CONFIGS[caste].maxHp;
  if (caste === 'queen') {
    return baseHp + (upgrades.queenHpLevel || 0) * 200;
  }
  if (caste === 'worker') {
    return baseHp + (upgrades.workerArmorLevel || 0) * 15;
  }
  if (caste === 'soldier') {
    return baseHp + (upgrades.soldierArmorLevel || 0) * 35;
  }
  if (caste === 'temp_guard') {
    return baseHp + (upgrades.soldierArmorLevel || 0) * 15;
  }
  if (caste === 'titan') {
    // Standard Titan is an armored melee juggernaut (360 base HP); Fire Titan is a ranged siege glass-cannon (260 base HP)
    const titanBase = queenType === 'fire' ? 260 : 360;
    const perLevel = queenType === 'fire' ? 85 : 100;
    return titanBase + (upgrades.titanHpLevel || 0) * perLevel;
  }
  return baseHp;
}

export function calculateAntRange(
  caste: AntCaste,
  upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  if (caste === 'spitter') {
    return CASTE_CONFIGS.spitter.range + (upgrades.spitterRangeLevel || 0) * 25;
  }
  if (caste === 'titan' && queenType === 'fire') {
    return 260 + (upgrades.spitterRangeLevel || 0) * 10;
  }
  return CASTE_CONFIGS[caste].range;
}

export function calculateAntAttackCooldown(
  caste: AntCaste,
  upgrades: UpgradesState,
  queenType: 'standard' | 'fire' = 'standard'
): number {
  if (caste === 'soldier') {
    return Math.max(0.32, CASTE_CONFIGS.soldier.attackCooldown / (1 + (upgrades.soldierAttackSpeedLevel || 0) * 0.15));
  }
  if (caste === 'spitter') {
    return Math.max(0.45, CASTE_CONFIGS.spitter.attackCooldown * Math.pow(0.85, upgrades.spitterAttackSpeedLevel || 0));
  }
  if (caste === 'titan' && queenType === 'fire') {
    return 1.5;
  }
  return CASTE_CONFIGS[caste].attackCooldown;
}

export function calculateWorkerHarvestYield(baseAmount: number, upgrades: UpgradesState): number {
  const lvl = upgrades.workerHarvestSpeedLevel || 0;
  return Math.max(1, Math.round(baseAmount * (1 + lvl * 0.2)));
}

export function calculateFireTitanDamage(upgrades: UpgradesState): number {
  // Single clean scaling (no double-counting titanDamageLevel)
  return Math.round(calculateAntDamage('titan', upgrades) * 1.15);
}

export function calculateProjectileDamageAfterArmor(rawDamage: number, enemyArmor: number = 0): number {
  return Math.max(1, Math.round(rawDamage - enemyArmor * 0.5));
}

export function calculateAntSpeed(caste: AntCaste, upgrades: UpgradesState): number {
  const baseSpeed = CASTE_CONFIGS[caste].speed;
  if (caste === 'worker') {
    return baseSpeed * (1 + (upgrades.workerSpeedLevel || 0) * 0.15);
  }
  return baseSpeed;
}

export function calculateIncomingDamage(rawDamage: number, caste: AntCaste, upgrades: UpgradesState): number {
  let reduction = 1.0;
  if (caste === 'soldier') {
    reduction *= Math.pow(0.85, upgrades.soldierArmorLevel || 0);
  } else if (caste === 'worker') {
    reduction *= Math.pow(0.88, upgrades.workerArmorLevel || 0);
  } else if (caste === 'titan') {
    reduction *= Math.pow(0.80, upgrades.titanArmorLevel || 0);
  } else if (caste === 'queen') {
    reduction *= Math.pow(0.90, upgrades.queenHpLevel || 0);
  }
  return Math.max(1, Math.round(rawDamage * reduction));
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
  existingBuildings: Array<{ gridX: number; gridY: number; tileWidth: number; tileHeight: number }>
): { canPlace: boolean; reason?: string } {
  const config = BUILDING_CONFIGS[type];
  if (!config) return { canPlace: false, reason: 'Bâtiment inconnu.' };

  if (resources.food < config.costFood) {
    return { canPlace: false, reason: `Nourriture insuffisante (${resources.food}/${config.costFood})` };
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

