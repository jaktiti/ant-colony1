import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine } from './engine';
import {
  BUILDING_CONFIGS,
  HARVESTER_LOCAL_FOOD_CAP,
  HARVESTER_MAX_COUNT,
  HARVESTER_PRODUCTION_MAX_LEVEL,
  STARTING_FOOD,
  getHarvesterLocalFoodCap,
  getHarvesterProductionMultiplier,
  getHarvesterProductionUpgradeCost,
  selectSmartForagerDepositTarget,
} from './rules';

function createMockCanvas() {
  const ctx: Record<string, unknown> = {
    save() {},
    restore() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    translate() {},
    scale() {},
    rotate() {},
    setLineDash() {},
    fillText() {},
    strokeText() {},
    measureText: () => ({ width: 20 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  return {
    width: 1280,
    height: 720,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    getContext: () => ctx,
    addEventListener() {},
    removeEventListener() {},
    style: {},
  } as unknown as HTMLCanvasElement;
}

function findMucusSpots(engine: AntColonyEngine, count: number): Array<{ col: number; row: number }> {
  const spots: Array<{ col: number; row: number }> = [];
  for (const tile of engine.mapTiles.values()) {
    if (!tile.blocked && tile.hasMucus) {
      const occupied = engine.buildings.some((b) => b.gridX === tile.col && b.gridY === tile.row);
      if (!occupied) {
        spots.push({ col: tile.col, row: tile.row });
        if (spots.length >= count) break;
      }
    }
  }
  // If map has fewer initial mucus tiles, spread mucus onto cleared tiles for test coverage
  if (spots.length < count) {
    for (const tile of engine.mapTiles.values()) {
      if (!tile.blocked && !tile.hasMucus) {
        const occupied = engine.buildings.some((b) => b.gridX === tile.col && b.gridY === tile.row);
        if (!occupied) {
          tile.hasMucus = true;
          spots.push({ col: tile.col, row: tile.row });
          if (spots.length >= count) break;
        }
      }
    }
  }
  return spots;
}

test('Forager Nest pure rules: 300 starting food, 50 N cost, max 20, x2/x4 tiers & buffer scaling', () => {
  assert.equal(STARTING_FOOD, 300);
  assert.equal(BUILDING_CONFIGS.harvester.costFood, 50);
  assert.equal(HARVESTER_MAX_COUNT, 20);
  assert.equal(HARVESTER_PRODUCTION_MAX_LEVEL, 2);

  assert.equal(getHarvesterProductionMultiplier(0), 1);
  assert.equal(getHarvesterProductionMultiplier(1), 2);
  assert.equal(getHarvesterProductionMultiplier(2), 4);

  assert.equal(getHarvesterLocalFoodCap(0), HARVESTER_LOCAL_FOOD_CAP); // 120
  assert.equal(getHarvesterLocalFoodCap(1), 240);
  assert.equal(getHarvesterLocalFoodCap(2), 480);

  assert.equal(getHarvesterProductionUpgradeCost(0), 1500);
  assert.equal(getHarvesterProductionUpgradeCost(1), 3500);
});

test('selectSmartForagerDepositTarget redirects trailing worker when leading worker will fill the closest nest', () => {
  const nestA = {
    id: 'h1',
    type: 'harvester' as const,
    team: 'red',
    hp: 200,
    worldX: 100,
    worldY: 100,
    localFood: 110,
    localFoodCapacity: 120,
  };
  const nestB = {
    id: 'h2',
    type: 'harvester' as const,
    team: 'red',
    hp: 200,
    worldX: 250,
    worldY: 100,
    localFood: 0,
    localFoodCapacity: 120,
  };

  // Worker 1 is already en route to nestA carrying 10 food (will fill nestA to 120/120)
  const worker1 = {
    id: 'w1',
    hp: 40,
    caste: 'worker',
    team: 'red',
    x: 120,
    y: 100,
    carryingAmount: 10,
    depositTargetBuildingId: 'h1',
    workerRole: 'harvester',
  };
  // Worker 2 is right behind worker1 (much closer to nestA than nestB)
  const worker2 = {
    id: 'w2',
    hp: 40,
    caste: 'worker',
    team: 'red',
    x: 130,
    y: 100,
    carryingAmount: 10,
    assignedBuildingId: 'h1',
    workerRole: 'harvester',
  };

  const chosen = selectSmartForagerDepositTarget(
    worker2,
    [nestA, nestB],
    [worker1, worker2],
    true
  );
  assert.equal(chosen?.id, 'h2', 'Trailing worker must divert immediately to nestB because worker1 will fill nestA');
});

test('Engine integration: 20-harvester cap, 20/20 unlock gate, personal x2/x4 persistence on loss, and smart partial deposit', () => {
  const engine = new AntColonyEngine(
    createMockCanvas(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'medium', mapLayout: 'random' }
  );

  assert.equal(engine.colonyResources.food, 300);

  // Give plenty of food & build 1 Storage Depot so local buffers & high caps are active
  engine.colonyResources.food = 20000;
  const spots = findMucusSpots(engine, 25);
  assert.ok(spots.length >= 23, 'Need at least 23 clear mucus tiles');

  assert.equal(engine.constructBuilding('storage_depot', spots[0].col, spots[0].row), true);

  // Build 19 Forager Nests -> production upgrade MUST remain locked!
  for (let i = 1; i <= 19; i++) {
    assert.equal(engine.constructBuilding('harvester', spots[i].col, spots[i].row), true);
  }
  assert.equal(engine.getPlayerHarvesterCount(false), 19);

  const firstNest = engine.buildings.find((b) => b.type === 'harvester')!;
  assert.equal(
    engine.queueHarvesterProductionUpgrade(firstNest.id),
    false,
    'Production upgrade must be blocked at 19/20 Forager Nests'
  );

  // Build the 20th Forager Nest -> 21st MUST be blocked!
  assert.equal(engine.constructBuilding('harvester', spots[20].col, spots[20].row), true);
  assert.equal(engine.getPlayerHarvesterCount(false), 20);
  assert.equal(
    engine.constructBuilding('harvester', spots[21].col, spots[21].row),
    false,
    '21st Forager Nest must be rejected'
  );

  // At 20/20: queue Tier 1 (1500 N) on firstNest; duplicate queuing while active is rejected
  const foodBeforeTier1 = engine.colonyResources.food;
  assert.equal(engine.queueHarvesterProductionUpgrade(firstNest.id), true);
  assert.equal(engine.colonyResources.food, foodBeforeTier1 - 1500);
  assert.equal(engine.queueHarvesterProductionUpgrade(firstNest.id), false);

  // Complete Tier 1 -> x2 multiplier, 240 buffer
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(15);
  assert.equal(firstNest.harvesterProductionLevel, 1);
  assert.equal(firstNest.localFoodCapacity, 240);

  // Queue Tier 2 (3500 N) and complete -> x4 multiplier, 480 buffer
  const foodBeforeTier2 = engine.colonyResources.food;
  assert.equal(engine.queueHarvesterProductionUpgrade(firstNest.id), true);
  assert.equal(engine.colonyResources.food, foodBeforeTier2 - 3500);

  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(23);
  assert.equal(firstNest.harvesterProductionLevel, 2);
  assert.equal(firstNest.localFoodCapacity, 480);

  // Third tier does not exist
  assert.equal(engine.queueHarvesterProductionUpgrade(firstNest.id), false);

  // Verify personal scope: secondNest is still level 0 (120 cap)
  const secondNest = engine.buildings.find((b) => b.type === 'harvester' && b.id !== firstNest.id)!;
  assert.equal(secondNest.harvesterProductionLevel, 0);
  assert.equal(secondNest.localFoodCapacity, 120);

  // Destroy the 20th nest -> back to 19/20:
  // firstNest KEEPS x4 bonus, but secondNest cannot start new upgrades until back to 20/20!
  const lastNest = engine.buildings.filter((b) => b.type === 'harvester')[19];
  lastNest.hp = 0;
  // @ts-expect-error accessing updateBuildings for test verification
  engine.updateBuildings(0.1);
  assert.equal(engine.getPlayerHarvesterCount(false), 19);
  assert.equal(firstNest.harvesterProductionLevel, 2);
  assert.equal(engine.queueHarvesterProductionUpgrade(secondNest.id), false);

  // Verify origin-building x4 harvest & partial deposit overflow without loss
  const originWorker = engine.ants.find(
    (a) => a.caste === 'worker' && a.assignedBuildingId === firstNest.id
  )!;
  assert.ok(originWorker);

  // Place a food node right next to originWorker -> harvesting 10 raw yields 10 * 4 = 40 food!
  engine.resources = [
    { id: 'res_test', type: 'food', x: originWorker.x + 2, y: originWorker.y + 2, amount: 50, maxAmount: 50, radius: 18 },
  ];
  originWorker.carryingAmount = 0;
  originWorker.carryingType = null;
  // @ts-expect-error accessing updateAnts for test verification
  engine.updateAnts(0.05);
  assert.equal(originWorker.carryingAmount, 40, 'Worker from x4 nest must harvest 40 food (10 * 4)');

  // Fill secondNest to 105/120 (only 15 room left) and place originWorker right next to secondNest
  // Fill all other nests to 100% except firstNest (0/480) and secondNest (105/120)
  for (const b of engine.buildings) {
    if (b.type === 'harvester' && b.id !== firstNest.id && b.id !== secondNest.id) {
      b.localFood = b.localFoodCapacity || 120;
    }
  }
  secondNest.localFood = 105;
  firstNest.localFood = 0;
  originWorker.x = secondNest.worldX + 5;
  originWorker.y = secondNest.worldY + 5;
  originWorker.depositTargetBuildingId = secondNest.id;

  // Tick 1: arrives at secondNest, deposits 15 (fills to 120/120), keeps exact 25 remaining!
  // @ts-expect-error accessing updateAnts for test verification
  engine.updateAnts(0.05);
  assert.equal(secondNest.localFood, 120);
  assert.equal(originWorker.carryingAmount, 25, 'Exact remainder (40 - 15 = 25) must stay on worker');

  // Tick 2: immediately diverts to firstNest (the open nest)!
  // @ts-expect-error accessing updateAnts for test verification
  engine.updateAnts(0.05);
  assert.equal(originWorker.depositTargetBuildingId, firstNest.id);
});
