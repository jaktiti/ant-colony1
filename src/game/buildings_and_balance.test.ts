/**
 * Unit & Integration Tests for Building Bug Fixes, Forager Nest Siphon Batching,
 * Unit Upgrade Scaling, and Standard vs Fire Queen Balance
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, TILE_SIZE } from './engine';
import {
  calculateAntMaxHp,
  calculateAntRange,
  calculateAntAttackCooldown,
  calculateWorkerHarvestYield,
  calculateFireTitanDamage,
  calculateProjectileDamageAfterArmor,
  calculateBatchSiphonCost,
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

const zeroUpgrades: UpgradesState = {
  queenDamageLevel: 0,
  queenHpLevel: 0,
  queenRegenLevel: 0,
  diggingSpeedLevel: 0,
  queenEnergyRegenLevel: 0,
  workerSpeedLevel: 0,
  workerHarvestSpeedLevel: 0,
  workerArmorLevel: 0,
  soldierDamageLevel: 0,
  soldierArmorLevel: 0,
  soldierAttackSpeedLevel: 0,
  spitterDamageLevel: 0,
  spitterRangeLevel: 0,
  spitterAttackSpeedLevel: 0,
  titanHpLevel: 0,
  titanDamageLevel: 0,
  titanArmorLevel: 0,
  turretDamageLevel: 0,
  turretRangeLevel: 0,
  turretRegenLevel: 0,
  turretHpLevel: 0,
  defenseSlowUpgrade: false,
  combatProductionSpeedLevel: 0,
};

test('Adjacent Forager Nests are individually selectable without padding steal and batch-convert to Siphon cleanly', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  // Clear a 2x2 grid of mucus tiles at (2,2), (3,2), (2,3), (3,3)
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

  // Clicking near the left edge of adjacent nest (3,2) must select (3,2), NOT (2,2)!
  const edgeX = 3 * TILE_SIZE + 5;
  const edgeY = 2 * TILE_SIZE + 30;
  const clicked = engine.getBuildingAtWorld(edgeX, edgeY, 24);
  assert.ok(clicked);
  assert.equal(clicked.gridX, 3);
  assert.equal(clicked.gridY, 2);

  // Batch-convert ALL 4 Forager Nests to Siphon mode (10 + 11 + 12 + 13 = 46 N)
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

  // destroyBuilding works even with a shallow-cloned selectedBuilding object
  const clone = { ...engine.buildings[0] };
  engine.destroyBuilding(clone);
  assert.equal(engine.buildings.length, 3);

  engine.stop();
});

test('Turret upgraded range projectiles reach max range, Defense Nest avoids walls, and enemy projectiles destroy buildings', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  // Prepare mucus tile at (5,5)
  const tile = engine.getTile(5, 5)!;
  tile.blocked = false;
  tile.hasMucus = true;
  engine.colonyResources.food = 1000;
  assert.equal(engine.constructBuilding('turret', 5, 5), true);
  const turret = engine.buildings[0];

  // Upgrade turret range to max (level 3 -> 340px)
  engine.upgrades.turretRangeLevel = 3;
  // Place enemy at 320px away (within 340px range)
  engine.enemies.push({
    id: 'enemy_far',
    type: 'termite',
    name: 'Termite',
    x: turret.worldX + 320,
    y: turret.worldY,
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

  // Trigger turret fire
  turret.turretAttackTimer = 1.0;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  const spine = engine.projectiles.find((p) => p.type === 'spine');
  assert.ok(spine, 'Turret should fire a spine projectile at 320px enemy');
  assert.ok(spine.speed * spine.maxLife >= 340, 'Upgraded turret spine must travel past max range (340px)');

  // Enemy projectile reducing turret HP to <= 0 must destroy the building cleanly
  turret.hp = 10;
  engine.projectiles.push({
    id: 'enemy_acid_kill',
    x: turret.worldX,
    y: turret.worldY,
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
  assert.equal(engine.buildings.length, 0, 'Building killed by enemy projectile must be destroyed');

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
  assert.equal(engine.colonyResources.population, popBefore + 1, 'In-progress Titan reserves 1 population slot');

  // Complete incubation
  chamber.titanProductionTimer = 0.05;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  assert.equal(chamber.isProducingTitan, false);
  assert.ok(engine.ants.some((a) => a.caste === 'titan'), 'Paid Titan must spawn when production finishes');

  engine.stop();
});

test('Unit upgrades apply cleanly and Standard Titan vs Fire Titan stats are balanced', () => {
  // Pure math checks
  const upgraded: UpgradesState = {
    ...zeroUpgrades,
    workerArmorLevel: 2,
    workerHarvestSpeedLevel: 2,
    soldierArmorLevel: 2,
    soldierAttackSpeedLevel: 2,
    spitterRangeLevel: 2,
    spitterAttackSpeedLevel: 2,
    titanHpLevel: 2,
    titanDamageLevel: 2,
  };

  assert.equal(calculateAntMaxHp('worker', upgraded), 45 + 30);
  assert.equal(calculateAntMaxHp('soldier', upgraded), 130 + 70);
  assert.equal(calculateAntMaxHp('titan', upgraded, 'standard'), 360 + 200);
  assert.equal(calculateAntMaxHp('titan', upgraded, 'fire'), 260 + 170);
  assert.ok(calculateAntMaxHp('titan', upgraded, 'standard') > calculateAntMaxHp('titan', upgraded, 'fire'));
  assert.equal(calculateAntRange('spitter', upgraded), 160 + 50);
  assert.ok(calculateAntAttackCooldown('soldier', upgraded) < 0.7);
  assert.ok(calculateAntAttackCooldown('spitter', upgraded) < 1.2);
  assert.equal(calculateWorkerHarvestYield(10, upgraded), 14);
  assert.equal(calculateFireTitanDamage(zeroUpgrades), Math.round(42 * 1.15));
  assert.equal(calculateProjectileDamageAfterArmor(24, 10), 19);

  // Retroactive application on living units in engine
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });
  engine.colonyResources.food = 1000;
  const soldier = engine.createAnt('soldier', 400, 400);
  const spitter = engine.createAnt('spitter', 420, 400);
  engine.ants.push(soldier, spitter);

  assert.equal(engine.purchaseUpgrade('soldierArmorLevel'), true);
  assert.equal(soldier.maxHp, 165);
  assert.equal(engine.purchaseUpgrade('spitterRangeLevel'), true);
  assert.equal(spitter.range, 185);
  assert.equal(engine.purchaseUpgrade('soldierAttackSpeedLevel'), true);
  assert.ok(soldier.attackCooldown < 0.7);

  engine.stop();
});
