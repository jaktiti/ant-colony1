/**
 * Unit Tests for Ant Colony Game Rules & Calculations
 * Single Resource, Multi-Tile Den Buildings, Turrets, Mucus Spreader, Dynamic Pop Cap & 5-Wave Bosses
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASTE_CONFIGS,
  BUILDING_CONFIGS,
  ENEMY_CONFIGS,
  QUEEN_UPGRADE_CONFIGS,
  TURRET_UPGRADE_CONFIGS,
  UPGRADE_CONFIGS,
  MAX_RESEARCH_QUEUE,
  DEFENSE_SLOW_UPGRADE_COST,
  createDefaultUpgrades,
  getResearchDuration,
  canQueueResearch,
  getUpgradeCost,
  calculateAntDamage,
  calculateAntMaxHp,
  calculateAntSpeed,
  calculateIncomingDamage,
  getArmorReductionPercent,
  calculateUnitRegenPerSec,
  canHatchAnt,
  generateWaveEnemies,
  calculateScore,
  canPlaceBuilding,
  canPlaceBuildingOnGrid,
  calculateMaxPopulation,
  isCasteUnlocked,
  calculateTurretStats,
  calculateEnemyEffectiveSpeed,
  calculateQueenEnergyRegen,
  canQueenInstantBreak,
  WORKER_MAX_CARRY_CAPACITY,
  getStealthUpgradeCost,
  getPassiveUpgradeCost,
  getBuildingAntUpgradeCost,
  calculateCombatRespawnTime,
} from './rules';
import { UpgradesState, ColonyResources, ResearchQueueItem } from './types';

const defaultUpgrades: UpgradesState = createDefaultUpgrades();

test('Caste configs use single resource and Queen has valid stats', () => {
  assert.ok(CASTE_CONFIGS.worker);
  assert.ok(CASTE_CONFIGS.soldier);
  assert.ok(CASTE_CONFIGS.spitter);
  assert.ok(CASTE_CONFIGS.titan);
  assert.ok(CASTE_CONFIGS.queen);
  assert.ok(CASTE_CONFIGS.temp_guard);

  assert.equal(CASTE_CONFIGS.worker.foodCost, 20);
  assert.equal(CASTE_CONFIGS.soldier.foodCost, 45);
  assert.equal(CASTE_CONFIGS.spitter.foodCost, 60);
  assert.equal(CASTE_CONFIGS.titan.foodCost, 120);
  assert.equal(CASTE_CONFIGS.queen.damage >= 30, true);
});

test('Building configs have correct costs, sizes, and footprints', () => {
  assert.equal(BUILDING_CONFIGS.harvester.costFood, 45);
  assert.equal(BUILDING_CONFIGS.harvester.tileWidth, 1);
  assert.equal(BUILDING_CONFIGS.harvester.tileHeight, 1);

  assert.equal(BUILDING_CONFIGS.defense_nest.costFood, 65);
  assert.equal(BUILDING_CONFIGS.defense_nest.tileWidth, 1);

  assert.equal(BUILDING_CONFIGS.soldier_chamber.costFood, 50);
  assert.equal(BUILDING_CONFIGS.soldier_chamber.tileWidth, 1);
  assert.equal(BUILDING_CONFIGS.soldier_chamber.tileHeight, 1);

  assert.equal(BUILDING_CONFIGS.spitter_den.costFood, 50);
  assert.equal(BUILDING_CONFIGS.spitter_den.tileWidth, 2);
  assert.equal(BUILDING_CONFIGS.spitter_den.tileHeight, 1);

  assert.equal(BUILDING_CONFIGS.titan_chamber.costFood, 120);
  assert.equal(BUILDING_CONFIGS.titan_chamber.tileWidth, 2);
  assert.equal(BUILDING_CONFIGS.titan_chamber.tileHeight, 2);

  assert.equal(BUILDING_CONFIGS.turret.costFood, 100);
  assert.equal(BUILDING_CONFIGS.turret.tileWidth, 1);

  assert.equal(BUILDING_CONFIGS.mucus_spreader.costFood, 300);
  assert.equal(BUILDING_CONFIGS.mucus_spreader.tileWidth, 1);
});

test('calculateMaxPopulation scales with military buildings up to 100', () => {
  assert.equal(calculateMaxPopulation([]), 15);
  assert.equal(calculateMaxPopulation([{ type: 'soldier_chamber' }]), 30);
  assert.equal(calculateMaxPopulation([{ type: 'soldier_chamber' }, { type: 'spitter_den' }]), 45);
  assert.equal(calculateMaxPopulation([{ type: 'soldier_chamber' }, { type: 'spitter_den' }, { type: 'titan_chamber' }]), 65);
  const many = [
    { type: 'soldier_chamber' as const },
    { type: 'soldier_chamber' as const },
    { type: 'spitter_den' as const },
    { type: 'spitter_den' as const },
    { type: 'titan_chamber' as const },
    { type: 'titan_chamber' as const },
    { type: 'titan_chamber' as const },
  ];
  assert.equal(calculateMaxPopulation(many), 100);
});

test('isCasteUnlocked and canHatchAnt require their respective military buildings', () => {
  const colony: ColonyResources = {
    food: 500,
    larvae: 5,
    maxLarvae: 15,
    population: 0,
    maxPopulation: 50,
  };

  assert.equal(isCasteUnlocked('worker', []), true);
  assert.equal(isCasteUnlocked('soldier', []), false);
  assert.equal(isCasteUnlocked('spitter', []), false);
  assert.equal(isCasteUnlocked('titan', []), false);

  assert.equal(canHatchAnt('soldier', colony, []).canHatch, false);

  const withSoldier = [{ type: 'soldier_chamber' as const }];
  assert.equal(isCasteUnlocked('soldier', withSoldier), true);
  assert.equal(canHatchAnt('soldier', colony, withSoldier).canHatch, true);

  const withSpitter = [{ type: 'spitter_den' as const }];
  assert.equal(isCasteUnlocked('spitter', withSpitter), true);
  assert.equal(canHatchAnt('spitter', colony, withSpitter).canHatch, true);

  const withTitan = [{ type: 'titan_chamber' as const }];
  assert.equal(isCasteUnlocked('titan', withTitan), true);
  assert.equal(canHatchAnt('titan', colony, withTitan).canHatch, true);
});

test('canPlaceBuildingOnGrid tests 2x1 and 2x2 footprints and Mucus Spreader exception', () => {
  const colony: ColonyResources = {
    food: 400,
    larvae: 4,
    maxLarvae: 15,
    population: 0,
    maxPopulation: 50,
  };

  const gridTiles: Record<string, { blocked: boolean; hasMucus: boolean }> = {
    '0,0': { blocked: false, hasMucus: true },
    '1,0': { blocked: false, hasMucus: true },
    '0,1': { blocked: false, hasMucus: true },
    '1,1': { blocked: false, hasMucus: true },
    '2,0': { blocked: true, hasMucus: false },
    '3,0': { blocked: false, hasMucus: false },
  };

  const getTile = (c: number, r: number) => gridTiles[`${c},${r}`] || null;

  assert.equal(canPlaceBuildingOnGrid('spitter_den', 0, 0, colony, getTile, []).canPlace, true);
  assert.equal(canPlaceBuildingOnGrid('titan_chamber', 0, 0, colony, getTile, []).canPlace, true);
  assert.equal(canPlaceBuildingOnGrid('spitter_den', 1, 0, colony, getTile, []).canPlace, false);
  assert.equal(canPlaceBuildingOnGrid('mucus_spreader', 3, 0, colony, getTile, []).canPlace, true);
  assert.equal(canPlaceBuildingOnGrid('harvester', 3, 0, colony, getTile, []).canPlace, false);
});

test('Streamlined 7 Queen upgrades and 4 local Turret upgrades follow exact rules', () => {
  assert.equal(QUEEN_UPGRADE_CONFIGS.length, 7);
  assert.equal(UPGRADE_CONFIGS.length, 7);
  assert.equal(TURRET_UPGRADE_CONFIGS.length, 4);
  assert.equal(DEFENSE_SLOW_UPGRADE_COST, 70);
  assert.equal(MAX_RESEARCH_QUEUE, 3);

  // Progressive research durations: 50s -> 70s -> 90s -> 110s
  assert.equal(getResearchDuration(1), 50);
  assert.equal(getResearchDuration(2), 70);
  assert.equal(getResearchDuration(3), 90);
  assert.equal(getResearchDuration(4), 110);

  // Queue validation: max 3, no duplicate upgrade stacking
  const queue: ResearchQueueItem[] = [
    { id: 'r1', upgradeId: 'meleeDamageLevel', name: 'Dégâts', targetLevel: 1, costFood: 50, duration: 50, remaining: 50 },
  ];
  assert.equal(canQueueResearch(queue, 'meleeDamageLevel', 0, 4, 500, 50).ok, false);
  assert.equal(canQueueResearch(queue, 'globalArmorLevel', 0, 4, 500, 55).ok, true);

  const fullQueue: ResearchQueueItem[] = [
    { id: 'r1', upgradeId: 'meleeDamageLevel', name: 'Dégâts', targetLevel: 1, costFood: 50, duration: 50, remaining: 50 },
    { id: 'r2', upgradeId: 'globalArmorLevel', name: 'Armure', targetLevel: 1, costFood: 55, duration: 50, remaining: 50 },
    { id: 'r3', upgradeId: 'unitRegenLevel', name: 'Régén.', targetLevel: 1, costFood: 65, duration: 50, remaining: 50 },
  ];
  assert.equal(canQueueResearch(fullQueue, 'titanHpLevel', 0, 2, 500, 85).ok, false);

  // Melee damage buffs Queen, Worker, Soldier, Titan, Guard — NEVER Spitter
  const meleeUp: UpgradesState = { ...defaultUpgrades, meleeDamageLevel: 2, spitterDamageLevel: 0 };
  assert.equal(calculateAntDamage('queen', meleeUp), 35 + 30);
  assert.equal(calculateAntDamage('worker', meleeUp), 4 + 6);
  assert.equal(calculateAntDamage('soldier', meleeUp), 18 + 12);
  assert.equal(calculateAntDamage('titan', meleeUp), 42 + 28);
  assert.equal(calculateAntDamage('spitter', meleeUp), 24);

  // Spitter acid damage applies ONLY to Spitter
  const acidUp: UpgradesState = { ...defaultUpgrades, spitterDamageLevel: 3 };
  assert.equal(calculateAntDamage('spitter', acidUp), 24 + 24);
  assert.equal(calculateAntDamage('soldier', acidUp), 18);

  // Global armor = pure damage reduction on ALL units (Spitters included), NO maxHp change
  const armorUp: UpgradesState = { ...defaultUpgrades, globalArmorLevel: 2 };
  assert.equal(calculateAntMaxHp('worker', armorUp), 45);
  assert.equal(calculateAntMaxHp('soldier', armorUp), 130);
  assert.equal(calculateAntMaxHp('spitter', armorUp), 85);
  assert.equal(calculateIncomingDamage(100, 'spitter', armorUp), Math.round(100 * Math.pow(0.88, 2)));
  assert.equal(calculateIncomingDamage(100, 'worker', armorUp), Math.round(100 * Math.pow(0.88, 2)));
  assert.equal(getArmorReductionPercent(2), 23);

  // Soldier-only speed (+25% lvl 1)
  const spdUp: UpgradesState = { ...defaultUpgrades, soldierSpeedLevel: 1 };
  assert.equal(calculateAntSpeed('soldier', spdUp), Math.round(105 * 1.25));
  assert.equal(calculateAntSpeed('worker', spdUp), 125);
  assert.equal(calculateAntSpeed('spitter', spdUp), 95);

  // Titan HP (+150 per level, max 2 = +300)
  const titanUp: UpgradesState = { ...defaultUpgrades, titanHpLevel: 2 };
  assert.equal(calculateAntMaxHp('titan', titanUp, 'standard'), 360 + 300);
  assert.equal(calculateAntMaxHp('titan', titanUp, 'fire'), 260 + 300);

  // Global passive unit regen (all units)
  const regenUp: UpgradesState = { ...defaultUpgrades, unitRegenLevel: 2 };
  assert.equal(calculateUnitRegenPerSec('queen', regenUp), 8);
  assert.equal(calculateUnitRegenPerSec('titan', regenUp), 6);
  assert.equal(calculateUnitRegenPerSec('soldier', regenUp), 3);
  assert.equal(calculateUnitRegenPerSec('spitter', regenUp), 3);
});

test('calculateTurretStats calculates local per-turret damage, range, hp, and regeneration', () => {
  const baseStats = calculateTurretStats({});
  assert.equal(baseStats.damage, 22);
  assert.equal(baseStats.range, 220);
  assert.equal(baseStats.maxHp, 350);
  assert.equal(baseStats.regenPerSec, 0);

  const stats = calculateTurretStats({
    turretDamageLevel: 2,
    turretRangeLevel: 1,
    turretHpLevel: 3,
    turretRegenLevel: 2,
  });
  assert.equal(stats.damage, 22 + 2 * 8);
  assert.equal(stats.range, 220 + 40);
  assert.equal(stats.maxHp, 350 + 3 * 100);
  assert.equal(stats.regenPerSec, 2 * 4);
});

test('spitter_bug enemy is defined with ranged attack stats', () => {
  const bug = ENEMY_CONFIGS.spitter_bug;
  assert.ok(bug);
  assert.equal(bug.isRanged, true);
  assert.equal(bug.range >= 160, true);
  assert.equal(bug.damage, 16);
});

test('generateWaveEnemies guarantees tough Boss every 5 waves', () => {
  const wave5 = generateWaveEnemies(5);
  assert.ok(wave5.some((w) => w.type === 'mantis_boss'));

  const wave10 = generateWaveEnemies(10);
  assert.ok(wave10.some((w) => w.type === 'termite_queen'));

  const wave15 = generateWaveEnemies(15);
  assert.ok(wave15.some((w) => w.type === 'beetle_boss' || w.type === 'mantis_boss'));

  const wave20 = generateWaveEnemies(20);
  assert.ok(wave20.some((w) => w.type === 'mantis_boss'));

  const wave25 = generateWaveEnemies(25);
  assert.ok(wave25.some((w) => w.type === 'termite_queen' || w.type === 'mantis_boss' || w.type === 'beetle_boss'));
});

test('canQueenInstantBreak requires at least 20 energy', () => {
  assert.equal(canQueenInstantBreak(20), true);
  assert.equal(canQueenInstantBreak(250), true);
  assert.equal(canQueenInstantBreak(19), false);
  assert.equal(canQueenInstantBreak(0), false);
});

test('calculateQueenEnergyRegen computes base 1 every 3s and scales with upgrades', () => {
  const baseRegen = calculateQueenEnergyRegen(defaultUpgrades);
  assert.ok(Math.abs(baseRegen - (1 / 3)) < 0.001);

  const upgradedRegen: UpgradesState = { ...defaultUpgrades, queenEnergyRegenLevel: 2 };
  const boosted = calculateQueenEnergyRegen(upgradedRegen);
  assert.ok(Math.abs(boosted - ((1 / 3) + 2.0)) < 0.001);
});

test('Worker max carry capacity is 10 food per trip', () => {
  assert.equal(WORKER_MAX_CARRY_CAPACITY, 10);
});

test('Harvester specialization costs scale progressively (Stealth from 5, Passive from 10)', () => {
  assert.equal(getStealthUpgradeCost(0), 5);
  assert.equal(getStealthUpgradeCost(1), 6);
  assert.equal(getStealthUpgradeCost(2), 7);
  assert.equal(getPassiveUpgradeCost(0), 10);
  assert.equal(getPassiveUpgradeCost(1), 11);
  assert.equal(getPassiveUpgradeCost(2), 12);
});

test('Building ant purchase cost starts at 60 and increases by 10 per purchase', () => {
  assert.equal(getBuildingAntUpgradeCost(0), 60);
  assert.equal(getBuildingAntUpgradeCost(1), 70);
  assert.equal(getBuildingAntUpgradeCost(2), 80);
  assert.equal(getBuildingAntUpgradeCost(9), 150);
});

test('Combat respawn speed upgrade reduces respawn time for soldiers and spitters', () => {
  const baseTime = 10;
  assert.equal(calculateCombatRespawnTime(baseTime, 0), 10);
  const lvl1 = calculateCombatRespawnTime(baseTime, 1);
  assert.ok(lvl1 < baseTime);
  const lvl3 = calculateCombatRespawnTime(baseTime, 3);
  assert.ok(lvl3 < lvl1);
});
