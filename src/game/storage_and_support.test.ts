import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_NO_DEPOT_FOOD_CAP,
  HARVESTER_LOCAL_FOOD_CAP,
  STORAGE_DEPOT_MAX_COUNT,
  STORAGE_DEPOT_BUILD_COSTS,
  STORAGE_BASE_WORKERS,
  STORAGE_MAX_WORKERS,
  STORAGE_WORKER_UPGRADE_COSTS,
  STORAGE_BASE_CAPACITY,
  STORAGE_TIER_STEP,
  STORAGE_MAX_TIER,
  STORAGE_FREE_UPKEEP_TIER,
  STORAGE_TIER_UPGRADE_COSTS,
  STORAGE_TIER_WAVE_UPKEEP,
  getStorageDepotBuildCost,
  getBuildingDynamicCost,
  getStorageWorkerUpgradeCost,
  calculateStorageDepotMaxWorkers,
  getStorageTierUpgradeCost,
  calculateStorageDepotWaveUpkeep,
  getStorageDepotEffectiveTier,
  calculateStorageDepotCapacity,
  calculateColonyFoodCap,
  SUPPORT_BASE_MITIGATION,
  SUPPORT_MAX_MITIGATION_LEVEL,
  SUPPORT_MITIGATION_UPGRADE_COSTS,
  SUPPORT_BASE_LINKS,
  SUPPORT_MAX_LINKS,
  SUPPORT_LINK_UPGRADE_COSTS,
  SUPPORT_FOOD_PER_BLOCKED_DAMAGE,
  getSupportMitigationUpgradeCost,
  calculateSupportMitigationRatio,
  getSupportLinkUpgradeCost,
  calculateSupportMaxLinks,
  calculateSupportInternalFoodCap,
  areBuildingsAdjacentOneTile,
  applySupportDamageMitigation,
  canPlaceBuildingOnGrid,
} from './rules';
import { AntColonyEngine, TILE_SIZE } from './engine';
import { BuildingEntity } from './types';

function createMockCanvas() {
  const noop = () => {};
  const ctx = {
    save: noop,
    restore: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    measureText: () => ({ width: 20 }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    drawImage: noop,
  };
  return {
    width: 1280,
    height: 800,
    style: { cursor: '' },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: noop,
    removeEventListener: noop,
  } as unknown as HTMLCanvasElement;
}

function createHeadlessEngine(): AntColonyEngine {
  return new AntColonyEngine(
    createMockCanvas(),
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    { gameMode: 'waves', mapSize: 'small', webglContainer: null }
  );
}

function findMucusCluster(engine: AntColonyEngine, minCount: number): Array<{ col: number; row: number }> {
  // Ensure a clean 4x4 mucus block near the center so tests are deterministic
  const baseCol = Math.floor(engine.mapCols / 2) - 2;
  const baseRow = Math.floor(engine.mapRows / 2) - 2;
  const coords: Array<{ col: number; row: number }> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const t = engine.getTile(baseCol + c, baseRow + r);
      if (t) {
        t.blocked = false;
        t.hasMucus = true;
        coords.push({ col: t.col, row: t.row });
      }
    }
  }
  assert.ok(coords.length >= minCount);
  return coords;
}

describe('Storage Depot (Grenier de Stockage) rules & math', () => {
  it('enforces max 3 buildings and progressive costs 50 / 300 / 500 N', () => {
    assert.equal(STORAGE_DEPOT_MAX_COUNT, 3);
    assert.deepEqual([...STORAGE_DEPOT_BUILD_COSTS], [50, 300, 500]);
    assert.equal(getStorageDepotBuildCost(0), 50);
    assert.equal(getStorageDepotBuildCost(1), 300);
    assert.equal(getStorageDepotBuildCost(2), 500);
    assert.equal(getBuildingDynamicCost('storage_depot', 0), 50);
    assert.equal(getBuildingDynamicCost('storage_depot', 1), 300);
    assert.equal(getBuildingDynamicCost('storage_depot', 2), 500);

    const tile = { col: 5, row: 5, blocked: false, hasMucus: true };
    const okFirst = canPlaceBuildingOnGrid(
      'storage_depot',
      5,
      5,
      { food: 50, larvae: 4, maxLarvae: 15, population: 0, maxPopulation: 15 },
      () => tile,
      [],
      { existingStorageCount: 0 }
    );
    assert.equal(okFirst.canPlace, true);

    const failSecondPoor = canPlaceBuildingOnGrid(
      'storage_depot',
      5,
      5,
      { food: 299, larvae: 4, maxLarvae: 15, population: 0, maxPopulation: 15 },
      () => tile,
      [],
      { existingStorageCount: 1 }
    );
    assert.equal(failSecondPoor.canPlace, false);

    const failFourthCap = canPlaceBuildingOnGrid(
      'storage_depot',
      5,
      5,
      { food: 5000, larvae: 4, maxLarvae: 15, population: 0, maxPopulation: 15 },
      () => tile,
      [],
      { existingStorageCount: 3 }
    );
    assert.equal(failFourthCap.canPlace, false);
  });

  it('scales carrier workers from 2 base to 4 max (200 N then 500 N)', () => {
    assert.equal(STORAGE_BASE_WORKERS, 2);
    assert.equal(STORAGE_MAX_WORKERS, 4);
    assert.deepEqual([...STORAGE_WORKER_UPGRADE_COSTS], [200, 500]);
    assert.equal(getStorageWorkerUpgradeCost(0), 200);
    assert.equal(getStorageWorkerUpgradeCost(1), 500);
    assert.equal(calculateStorageDepotMaxWorkers({ storageWorkerLevel: 0 }), 2);
    assert.equal(calculateStorageDepotMaxWorkers({ storageWorkerLevel: 1 }), 3);
    assert.equal(calculateStorageDepotMaxWorkers({ storageWorkerLevel: 2 }), 4);
    assert.equal(calculateStorageDepotMaxWorkers({ storageWorkerLevel: 99 }), 4);
  });

  it('scales storage capacity from 2000 N by +2000 per tier up to 16000 N (tier 7) with tier 1 = 1000 N', () => {
    assert.equal(STORAGE_BASE_CAPACITY, 2000);
    assert.equal(STORAGE_TIER_STEP, 2000);
    assert.equal(STORAGE_MAX_TIER, 7);
    assert.equal(getStorageTierUpgradeCost(0), 1000);
    // Strictly increasing tier costs
    for (let i = 1; i < STORAGE_TIER_UPGRADE_COSTS.length; i++) {
      assert.ok(STORAGE_TIER_UPGRADE_COSTS[i] > STORAGE_TIER_UPGRADE_COSTS[i - 1]);
    }
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 0 }), 2000);
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 1 }), 4000);
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 4 }), 10000);
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 7 }), 16000);
  });

  it('applies per-wave upkeep on tiers 5/6/7 (100/200/300 N) and drops to tier 4 cap when paused', () => {
    assert.equal(STORAGE_FREE_UPKEEP_TIER, 4);
    assert.equal(STORAGE_TIER_WAVE_UPKEEP[5], 100);
    assert.equal(STORAGE_TIER_WAVE_UPKEEP[6], 200);
    assert.equal(STORAGE_TIER_WAVE_UPKEEP[7], 300);

    assert.equal(calculateStorageDepotWaveUpkeep({ storageTierLevel: 4 }), 0);
    assert.equal(calculateStorageDepotWaveUpkeep({ storageTierLevel: 5 }), 100);
    assert.equal(calculateStorageDepotWaveUpkeep({ storageTierLevel: 6 }), 200);
    assert.equal(calculateStorageDepotWaveUpkeep({ storageTierLevel: 7 }), 300);

    // Paused tier 7 drops effective tier to 4 (10000 N) and restores when unpaused
    assert.equal(getStorageDepotEffectiveTier({ storageTierLevel: 7, storageUpkeepPaused: true }), 4);
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 7, storageUpkeepPaused: true }), 10000);
    assert.equal(calculateStorageDepotCapacity({ storageTierLevel: 7, storageUpkeepPaused: false }), 16000);

    // Colony cap defaults to BASE_NO_DEPOT_FOOD_CAP with 0 depots, sums active depots otherwise
    assert.equal(calculateColonyFoodCap([]), BASE_NO_DEPOT_FOOD_CAP);
    assert.equal(
      calculateColonyFoodCap([
        { type: 'storage_depot', hp: 300, storageTierLevel: 0, storageUpkeepPaused: false },
        { type: 'storage_depot', hp: 300, storageTierLevel: 7, storageUpkeepPaused: true },
      ]),
      12000
    );
  });
});

describe('Support Bastion (Bastion de Soutien) rules & math', () => {
  it('starts at 10% damage reduction and scales +10% per tier up to 70% (tier 1 = 500 N)', () => {
    assert.equal(SUPPORT_BASE_MITIGATION, 0.1);
    assert.equal(SUPPORT_MAX_MITIGATION_LEVEL, 6);
    assert.equal(getSupportMitigationUpgradeCost(0), 500);
    for (let i = 1; i < SUPPORT_MITIGATION_UPGRADE_COSTS.length; i++) {
      assert.ok(SUPPORT_MITIGATION_UPGRADE_COSTS[i] > SUPPORT_MITIGATION_UPGRADE_COSTS[i - 1]);
    }
    assert.equal(calculateSupportMitigationRatio({ supportMitigationLevel: 0 }), 0.1);
    assert.equal(calculateSupportMitigationRatio({ supportMitigationLevel: 1 }), 0.2);
    assert.equal(calculateSupportMitigationRatio({ supportMitigationLevel: 6 }), 0.7);
  });

  it('starts at 2 linked buildings and scales up to 4 max (200 N then 500 N)', () => {
    assert.equal(SUPPORT_BASE_LINKS, 2);
    assert.equal(SUPPORT_MAX_LINKS, 4);
    assert.deepEqual([...SUPPORT_LINK_UPGRADE_COSTS], [200, 500]);
    assert.equal(getSupportLinkUpgradeCost(0), 200);
    assert.equal(getSupportLinkUpgradeCost(1), 500);
    assert.equal(calculateSupportMaxLinks({ supportLinkLevel: 0 }), 2);
    assert.equal(calculateSupportMaxLinks({ supportLinkLevel: 1 }), 3);
    assert.equal(calculateSupportMaxLinks({ supportLinkLevel: 2 }), 4);
  });

  it('strictly enforces 1-tile adjacency including diagonals (Chebyshev distance <= 1)', () => {
    const bastion = { gridX: 10, gridY: 10, tileWidth: 1, tileHeight: 1 };
    // Orthogonally adjacent
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 11, gridY: 10, tileWidth: 1, tileHeight: 1 }), true);
    // Diagonally adjacent (1 block corner)
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 11, gridY: 11, tileWidth: 1, tileHeight: 1 }), true);
    // 2 tiles away (rejected!)
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 12, gridY: 10, tileWidth: 1, tileHeight: 1 }), false);
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 12, gridY: 12, tileWidth: 1, tileHeight: 1 }), false);
    // 2x2 building touching at 1 tile
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 11, gridY: 11, tileWidth: 2, tileHeight: 2 }), true);
    assert.equal(areBuildingsAdjacentOneTile(bastion, { gridX: 12, gridY: 11, tileWidth: 2, tileHeight: 2 }), false);
  });

  it('consumes internal food proportional to blocked damage and stops mitigating when empty', () => {
    // 50% reduction (level 4) on 100 damage -> 50 blocked, 10 food consumed (0.2 food/dmg)
    const full = applySupportDamageMitigation(100, { supportMitigationLevel: 4, internalFood: 100 });
    assert.equal(full.blockedDamage, 50);
    assert.equal(full.finalDamage, 50);
    assert.equal(full.foodConsumed, 50 * SUPPORT_FOOD_PER_BLOCKED_DAMAGE);
    assert.equal(full.remainingInternalFood, 90);

    // Partial food: only 4 food left -> can block at most 20 damage (4 / 0.2)
    const partial = applySupportDamageMitigation(100, { supportMitigationLevel: 6, internalFood: 4 });
    assert.equal(partial.blockedDamage, 20);
    assert.equal(partial.finalDamage, 80);
    assert.equal(partial.remainingInternalFood, 0);

    // Empty reserve: 0% mitigation!
    const empty = applySupportDamageMitigation(100, { supportMitigationLevel: 6, internalFood: 0 });
    assert.equal(empty.blockedDamage, 0);
    assert.equal(empty.finalDamage, 100);
    assert.equal(empty.foodConsumed, 0);
  });
});

describe('Engine integration: Storage Depot logistics, wave upkeep & Support Bastion shield', () => {
  it('builds up to 3 Storage Depots at 50/300/500 N, spawns 2 carriers each, and blocks a 4th', () => {
    const engine = createHeadlessEngine();
    const tiles = findMucusCluster(engine, 6);
    engine.colonyResources.food = 2000;

    assert.equal(engine.constructBuilding('storage_depot', tiles[0].col, tiles[0].row), true);
    assert.equal(engine.colonyResources.food, 1950); // -50
    assert.equal(engine.ants.filter((a) => a.workerRole === 'storage_carrier').length, 2);

    assert.equal(engine.constructBuilding('storage_depot', tiles[1].col, tiles[1].row), true);
    assert.equal(engine.colonyResources.food, 1650); // -300

    assert.equal(engine.constructBuilding('storage_depot', tiles[2].col, tiles[2].row), true);
    assert.equal(engine.colonyResources.food, 1150); // -500

    // 4th depot must be rejected
    assert.equal(engine.constructBuilding('storage_depot', tiles[3].col, tiles[3].row), false);
    assert.equal(engine.getPlayerStorageDepotCount(), 3);
    assert.equal(engine.colonyResources.maxFood, 6000);
  });

  it('pauses tier 5-7 storage cap on wave upkeep shortage without deleting food, then restores when food returns', () => {
    const engine = createHeadlessEngine();
    const tiles = findMucusCluster(engine, 2);
    engine.colonyResources.food = 1000;

    assert.equal(engine.constructBuilding('storage_depot', tiles[0].col, tiles[0].row), true);
    const depot = engine.buildings.find((b) => b.type === 'storage_depot')!;
    depot.storageTierLevel = 7; // 16 000 N cap, 300 N wave upkeep

    // Wave starts with only 150 N (< 300 N upkeep) -> pauses to Tier 4 (10 000 N)
    engine.colonyResources.food = 150;
    const unpaid = engine.processStorageDepotWaveUpkeep();
    assert.equal(unpaid.pausedCount, 1);
    assert.equal(depot.storageUpkeepPaused, true);
    assert.equal(engine.colonyResources.food, 150); // Food NOT destroyed
    assert.equal(engine.colonyResources.maxFood, 10000); // Dropped to Tier 4 cap

    // Later colony gains food >= 300 N -> next wave/tick pays 300 N and restores Tier 7 (16 000 N)
    engine.colonyResources.food = 500;
    const paid = engine.processStorageDepotWaveUpkeep();
    assert.equal(paid.totalPaid, 300);
    assert.equal(paid.restoredCount, 1);
    assert.equal(depot.storageUpkeepPaused, false);
    assert.equal(engine.colonyResources.food, 200);
    assert.equal(engine.colonyResources.maxFood, 16000);
  });

  it('enforces 1-tile adjacency, max 2 links, anti-stacking, and internal food shield drain on Support Bastion', () => {
    const engine = createHeadlessEngine();
    const tiles = findMucusCluster(engine, 16);
    engine.colonyResources.food = 3000;

    // Place Support Bastion at (baseCol+1, baseRow+1)
    const baseCol = tiles[0].col;
    const baseRow = tiles[0].row;
    assert.equal(engine.constructBuilding('support_bastion', baseCol + 1, baseRow + 1), true);
    const bastion = engine.buildings.find((b) => b.type === 'support_bastion')!;
    assert.equal(engine.ants.filter((a) => a.workerRole === 'support_supplier').length, 1);

    // Place 3 adjacent buildings (orthogonal + diagonal) and 1 far building (2 tiles away)
    assert.equal(engine.constructBuilding('turret', baseCol + 2, baseRow + 1), true); // adj right
    assert.equal(engine.constructBuilding('turret', baseCol + 2, baseRow + 2), true); // adj diagonal
    assert.equal(engine.constructBuilding('turret', baseCol + 1, baseRow + 2), true); // adj down
    assert.equal(engine.constructBuilding('turret', baseCol + 3, baseRow + 1), true); // 2 tiles away!

    const turrets = engine.buildings.filter((b) => b.type === 'turret');
    const [adjRight, adjDiag, adjDown, farTurret] = turrets;

    // Linking far turret (2 tiles away) fails
    const farRes = engine.toggleSupportBuildingLink(bastion.id, farTurret.id);
    assert.equal(farRes.ok, false);

    // Linking 2 adjacent buildings succeeds, 3rd rejected until supportLinkLevel upgraded
    assert.equal(engine.toggleSupportBuildingLink(bastion.id, adjRight.id).linked, true);
    assert.equal(engine.toggleSupportBuildingLink(bastion.id, adjDiag.id).linked, true);
    assert.equal(engine.toggleSupportBuildingLink(bastion.id, adjDown.id).ok, false);

    // With 0 internalFood -> NO mitigation
    const hpBeforeEmpty = adjRight.hp;
    const resEmpty = engine.applyDamageToBuilding(adjRight, 50);
    assert.equal(resEmpty.blockedDamage, 0);
    assert.equal(resEmpty.finalDamage, 50);
    assert.equal(adjRight.hp, hpBeforeEmpty - 50);

    // Refill bastion internal food and upgrade mitigation to tier 5 (60%)
    bastion.internalFood = 100;
    bastion.supportMitigationLevel = 5; // 60% reduction
    const hpBeforeFueled = adjRight.hp;
    const resFueled = engine.applyDamageToBuilding(adjRight, 50);
    assert.equal(resFueled.blockedDamage, 30);
    assert.equal(resFueled.finalDamage, 20);
    assert.equal(adjRight.hp, hpBeforeFueled - 20);
    assert.equal(bastion.internalFood, 100 - 30 * SUPPORT_FOOD_PER_BLOCKED_DAMAGE);
  });

  it('has Storage Carrier haul Forager Nest localFood and Support Supplier prefer Storage Depot then Forager Nest fallback', () => {
    const engine = createHeadlessEngine();
    const tiles = findMucusCluster(engine, 8);
    engine.colonyResources.food = 1000;

    // Build Harvester + Storage Depot + Support Bastion right next to each other
    assert.equal(engine.constructBuilding('harvester', tiles[0].col, tiles[0].row), true);
    assert.equal(engine.constructBuilding('storage_depot', tiles[1].col, tiles[1].row), true);
    assert.equal(engine.constructBuilding('support_bastion', tiles[2].col, tiles[2].row), true);

    const harvester = engine.buildings.find((b) => b.type === 'harvester')!;
    const depot = engine.buildings.find((b) => b.type === 'storage_depot')!;
    const bastion = engine.buildings.find((b) => b.type === 'support_bastion')!;

    // Seed localFood on harvester and verify carrier picks it up and delivers to colony food
    harvester.localFood = HARVESTER_LOCAL_FOOD_CAP;
    const carrier = engine.ants.find((a) => a.workerRole === 'storage_carrier')!;
    carrier.x = harvester.worldX;
    carrier.y = harvester.worldY;
    const foodBeforeCarrier = engine.colonyResources.food;

    // Tick so carrier picks up from harvester
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.ok(carrier.carryingAmount > 0);
    assert.ok((harvester.localFood || 0) < HARVESTER_LOCAL_FOOD_CAP);

    // Move carrier to depot and tick delivery
    carrier.x = depot.worldX;
    carrier.y = depot.worldY;
    const carried = carrier.carryingAmount;
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.equal(carrier.carryingAmount, 0);
    assert.equal(engine.colonyResources.food, foodBeforeCarrier + carried);

    // Test Support Supplier priority:
    // 1) When colony food > 0, draws from Storage Depot
    const supplier = engine.ants.find((a) => a.workerRole === 'support_supplier')!;
    supplier.x = depot.worldX;
    supplier.y = depot.worldY;
    bastion.internalFood = 0;
    const foodBeforeSupplier = engine.colonyResources.food;
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.ok(supplier.carryingAmount > 0);
    assert.ok(engine.colonyResources.food < foodBeforeSupplier);

    // Deliver to bastion
    supplier.x = bastion.worldX;
    supplier.y = bastion.worldY;
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.ok((bastion.internalFood || 0) > 0);

    // 2) Last-resort fallback: when colony food === 0, supplier draws from Harvester localFood!
    engine.colonyResources.food = 0;
    harvester.localFood = 50;
    supplier.carryingAmount = 0;
    supplier.x = harvester.worldX;
    supplier.y = harvester.worldY;
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.ok(supplier.carryingAmount > 0);
    assert.ok((harvester.localFood || 0) < 50);
  });

  it('queues personal upgrades cleanly on Storage Depot and Support Bastion', () => {
    const engine = createHeadlessEngine();
    const tiles = findMucusCluster(engine, 4);
    engine.colonyResources.food = 5000;

    assert.equal(engine.constructBuilding('storage_depot', tiles[0].col, tiles[0].row), true);
    assert.equal(engine.constructBuilding('support_bastion', tiles[1].col, tiles[1].row), true);
    const depot = engine.buildings.find((b) => b.type === 'storage_depot') as BuildingEntity;
    const bastion = engine.buildings.find((b) => b.type === 'support_bastion') as BuildingEntity;

    assert.equal(engine.queueStorageWorkerUpgrade(depot.id), true);
    assert.equal(engine.queueStorageTierUpgrade(depot.id), true);
    assert.equal(depot.researchQueue?.length, 2);

    assert.equal(engine.queueSupportMitigationUpgrade(bastion.id), true);
    assert.equal(engine.queueSupportLinkUpgrade(bastion.id), true);
    assert.equal(bastion.researchQueue?.length, 2);
    assert.equal(calculateSupportInternalFoodCap(bastion), 600);
    assert.ok(TILE_SIZE > 0);
  });
});
