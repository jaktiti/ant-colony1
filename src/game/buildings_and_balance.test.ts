/**
 * Unit & Integration Tests for Building Bug Fixes, Forager Nest Siphon Batching,
 * Unit Upgrade Scaling, and Standard vs Fire Queen Balance
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, TILE_SIZE } from './engine';
import {
  calculateAntMaxHp,
  calculateAntDamage,
  calculateAntSpeed,
  calculateFireTitanDamage,
  calculateProjectileDamageAfterArmor,
  calculateBatchSiphonCost,
  createDefaultUpgrades,
} from './rules';
import { UpgradesState } from './types';

function createMockCanvas(): HTMLCanvasElement {
  return {
    width: 1280,
    height: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: () => {},
    removeEventListener: () => {},
    getContext: () => ({
      resetTransform: () => {},
      scale: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      fillText: () => {},
      measureText: () => ({ width: 50 }),
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      drawImage: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      setLineDash: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
    }),
  } as unknown as HTMLCanvasElement;
}

const zeroUpgrades: UpgradesState = createDefaultUpgrades();

test('Adjacent Forager Nests are individually selectable without padding steal and batch-convert to Siphon cleanly', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  const coords = [
    [2, 2],
    [3, 2],
    [2, 3],
    [3, 3],
  ];
  for (const [c, r] of coords) {
    const t = engine.getTile(c, r)!;
    t.blocked = false;
    t.hasMucus = true;
  }

  engine.colonyResources.food = 500;
  for (const [c, r] of coords) {
    assert.equal(engine.constructBuilding('harvester', c, r), true);
  }
  assert.equal(engine.buildings.length, 4);

  const edgeX = 3 * TILE_SIZE + 5;
  const edgeY = 2 * TILE_SIZE + 30;
  const clicked = engine.getBuildingAtWorld(edgeX, edgeY, 24);
  assert.ok(clicked);
  assert.equal(clicked.gridX, 3);
  assert.equal(clicked.gridY, 2);

  assert.equal(calculateBatchSiphonCost(0, 4), 46);
  const foodBefore = engine.colonyResources.food;
  const converted = engine.specializeAllHarvestersToSiphon();
  assert.equal(converted, 4);
  assert.equal(engine.colonyResources.food, foodBefore - 46);
  assert.equal(engine.passiveHarvesterCount, 4);
  assert.equal(
    engine.buildings.every((b) => b.specialization === 'passive_siphon' && b.mode === 'passive_siphon'),
    true
  );

  const clone = { ...engine.buildings[0] };
  engine.destroyBuilding(clone);
  assert.equal(engine.buildings.length, 3);

  engine.stop();
});

test('Local Turret upgrades isolate per turret, disable firing while upgrading, and Defense Nest slow is local & instant', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  for (const [c, r] of [[5, 5], [7, 5], [5, 7], [7, 7]]) {
    const t = engine.getTile(c, r)!;
    t.blocked = false;
    t.hasMucus = true;
  }
  engine.colonyResources.food = 1500;
  assert.equal(engine.constructBuilding('turret', 5, 5), true);
  assert.equal(engine.constructBuilding('turret', 7, 5), true);
  assert.equal(engine.constructBuilding('defense_nest', 5, 7), true);
  assert.equal(engine.constructBuilding('defense_nest', 7, 7), true);

  const turretA = engine.buildings[0];
  const turretB = engine.buildings[1];
  const nestA = engine.buildings[2];
  const nestB = engine.buildings[3];

  // Defense Nest Slow Slime is instant & applies ONLY to nestA (not nestB)
  const foodBeforeSlow = engine.colonyResources.food;
  assert.equal(engine.upgradeDefenseNestSlow(nestA.id), true);
  assert.equal(engine.colonyResources.food, foodBeforeSlow - 70);
  assert.equal(nestA.hasSlowUpgrade, true);
  assert.equal(nestB.hasSlowUpgrade, false);
  // Buying twice on same nest fails
  assert.equal(engine.upgradeDefenseNestSlow(nestA.id), false);

  // Place enemy inside turretA range
  engine.enemies.push({
    id: 'enemy_near',
    type: 'termite',
    name: 'Termite',
    x: turretA.worldX + 120,
    y: turretA.worldY,
    vx: 0,
    vy: 0,
    targetPos: null,
    radius: 10,
    angle: 0,
    speed: 0,
    hp: 50,
    maxHp: 50,
    damage: 10,
    range: 20,
    attackCooldown: 1,
    lastAttackTime: 0,
    bountyFood: 15,
    armor: 1,
    visionRange: 200,
    isTelegraphing: false,
    telegraphTimer: 0,
    hitFlashTimer: 0,
    targetAntId: null,
    targetBuildingId: null,
  });

  // Queue local range upgrade on turretA -> turretA CANNOT fire while upgrading!
  assert.equal(engine.queueTurretUpgrade(turretA.id, 'turretRangeLevel'), true);
  // Duplicate stacking on same turret is rejected
  assert.equal(engine.queueTurretUpgrade(turretA.id, 'turretRangeLevel'), false);
  turretA.turretAttackTimer = 2.0;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  assert.equal(engine.projectiles.some((p) => p.type === 'spine'), false, 'Turret must NOT fire while upgrading');

  // Complete turretA range upgrade (50s) -> ONLY turretA gains turretRangeLevel = 1 (turretB stays 0)
  turretA.researchQueue![0].remaining = 0.05;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  assert.equal(turretA.turretRangeLevel, 1);
  assert.equal(turretB.turretRangeLevel, 0);
  assert.equal(turretA.researchQueue!.length, 0);

  // Now set turretA to max local range (3 -> 340px) and verify firing resumes and reaches 320px enemy
  turretA.turretRangeLevel = 3;
  engine.enemies[0].x = turretA.worldX + 320;
  turretA.turretAttackTimer = 1.0;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  const spine = engine.projectiles.find((p) => p.type === 'spine');
  assert.ok(spine, 'Turret must resume firing after upgrade finishes');
  assert.ok(spine.speed * spine.maxLife >= 340, 'Upgraded turret spine must travel past max range (340px)');

  // Enemy projectile reducing turretA HP to <= 0 must destroy the building cleanly
  turretA.hp = 10;
  engine.projectiles.push({
    id: 'enemy_acid_kill',
    x: turretA.worldX,
    y: turretA.worldY,
    vx: 0,
    vy: 0,
    speed: 260,
    damage: 25,
    isFriendly: false,
    type: 'acid',
    life: 0.5,
    maxLife: 0.5,
  });
  // @ts-expect-error accessing updateProjectiles for test verification
  engine.updateProjectiles(0.016);
  assert.equal(engine.buildings.some((b) => b.id === turretA.id), false);

  engine.stop();
});

test('Titan Chamber reserves population during incubation so 200 N Titan always spawns', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  for (let r = 4; r <= 5; r++) {
    for (let c = 4; c <= 5; c++) {
      const t = engine.getTile(c, r)!;
      t.blocked = false;
      t.hasMucus = true;
    }
  }

  engine.colonyResources.food = 500;
  assert.equal(engine.constructBuilding('titan_chamber', 4, 4), true);
  const chamber = engine.buildings[0];
  const popBefore = engine.colonyResources.population;
  assert.equal(engine.buyTitan(chamber.id), true);
  engine.updateColonyPopulation();
  assert.equal(engine.colonyResources.population, popBefore + 1);

  chamber.titanProductionTimer = 0.05;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  assert.equal(chamber.isProducingTitan, false);
  assert.ok(engine.ants.some((a) => a.caste === 'titan'));

  engine.stop();
});

test('Queen 3-slot research queue enforces timer, lock, 100% cancel refund, and applies upgrades to living units', () => {
  const upgraded: UpgradesState = {
    ...zeroUpgrades,
    meleeDamageLevel: 2,
    spitterDamageLevel: 2,
    soldierSpeedLevel: 1,
    titanHpLevel: 2,
  };
  assert.equal(calculateAntMaxHp('titan', upgraded, 'standard'), 360 + 300);
  assert.equal(calculateAntMaxHp('titan', upgraded, 'fire'), 260 + 300);
  assert.equal(calculateAntDamage('soldier', upgraded), 18 + 12);
  assert.equal(calculateAntDamage('spitter', upgraded), 24 + 16);
  assert.equal(calculateAntSpeed('soldier', upgraded), Math.round(105 * 1.25));
  assert.equal(calculateFireTitanDamage(zeroUpgrades), Math.round(42 * 1.15));
  assert.equal(calculateProjectileDamageAfterArmor(24, 10), 19);

  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });
  engine.colonyResources.food = 1000;
  const soldier = engine.createAnt('soldier', 400, 400);
  const spitter = engine.createAnt('spitter', 420, 400);
  engine.ants.push(soldier, spitter);

  // Queue 3 different upgrades
  assert.equal(engine.queueQueenUpgrade('meleeDamageLevel'), true);
  // Cannot stack same upgrade while active
  assert.equal(engine.queueQueenUpgrade('meleeDamageLevel'), false);
  assert.equal(engine.queueQueenUpgrade('soldierSpeedLevel'), true);
  assert.equal(engine.queueQueenUpgrade('spitterDamageLevel'), true);
  // 4th upgrade rejected (queue max = 3)
  assert.equal(engine.queueQueenUpgrade('titanHpLevel'), false);
  assert.equal(engine.queenResearchQueue.length, 3);
  assert.equal(engine.queenResearchQueue[0].duration, 50);

  // Cancel 3rd item (spitterDamageLevel) -> 100% refund & unlocked
  const foodBeforeCancel = engine.colonyResources.food;
  const thirdCost = engine.queenResearchQueue[2].costFood;
  assert.equal(engine.cancelQueenResearch(2), true);
  assert.equal(engine.colonyResources.food, foodBeforeCancel + thirdCost);
  assert.equal(engine.queenResearchQueue.length, 2);

  // Finish item #1 (meleeDamageLevel) -> Soldier gains +6 dmg, Spitter stays 24 dmg!
  engine.queenResearchQueue[0].remaining = 0.05;
  // @ts-expect-error accessing updateQueenResearch for test verification
  engine.updateQueenResearch(0.1);
  assert.equal(engine.upgrades.meleeDamageLevel, 1);
  assert.equal(soldier.damage, 24);
  assert.equal(spitter.damage, 24);

  // Finish item #2 (soldierSpeedLevel) -> Soldier speed increases +25%, Spitter unchanged
  engine.queenResearchQueue[0].remaining = 0.05;
  // @ts-expect-error accessing updateQueenResearch for test verification
  engine.updateQueenResearch(0.1);
  assert.equal(engine.upgrades.soldierSpeedLevel, 1);
  assert.equal(soldier.speed, Math.round(105 * 1.25));
  assert.equal(spitter.speed, 95);

  engine.stop();
});
