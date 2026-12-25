/**
 * Headless Integration Test for Harvester Specialization and Pathfinding
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, MAP_COLS, MAP_ROWS, TILE_SIZE } from './engine';
import { getStealthUpgradeCost, getPassiveUpgradeCost, WORKER_MAX_CARRY_CAPACITY } from './rules';
import { findAStarPath, calculateContourStep } from './pathfinding';
import { MapTile } from './types';

test('Harvester building initializes with standard worker and specialization none', () => {
  // Mock minimal canvas
  const canvas = {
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

  let stateUpdateData: any = null;
  const engine = new AntColonyEngine(canvas, {
    onStateUpdate: (data) => {
      stateUpdateData = data;
    },
    onGameOver: () => {},
    onVictory: () => {},
  }, { isEndlessMode: true });

  assert.equal(engine.isEndlessMode, true);
  assert.equal(engine.wave.isEndlessMode, true);
  assert.equal(engine.stealthHarvesterCount, 0);
  assert.equal(engine.passiveHarvesterCount, 0);

  // Make a tile inside burrow with mucus
  const burrowTile = engine.mapTiles[0]; // (col 0, row 0)
  burrowTile.blocked = false;
  burrowTile.hasMucus = true;

  // Construct first Harvester
  engine.colonyResources.food = 200;
  const built1 = engine.constructBuilding('harvester', 0, 0);
  assert.equal(built1, true);

  const bld1 = engine.buildings.find((b) => b.type === 'harvester')!;
  assert.ok(bld1);
  assert.equal(bld1.specialization, 'none');
  assert.equal(bld1.mode, 'standard');

  // Dedicated worker should be non-cloaked
  const worker1 = engine.ants.find((a) => a.assignedBuildingId === bld1.id);
  assert.ok(worker1);
  assert.equal(worker1.isCloaked, false);

  // Check progressive upgrade costs
  assert.equal(getStealthUpgradeCost(engine.stealthHarvesterCount), 5);
  assert.equal(getPassiveUpgradeCost(engine.passiveHarvesterCount), 10);

  // Specialize bld1 to Stealth Worker (costs 5 N)
  const prevFood = engine.colonyResources.food;
  const upgraded = engine.specializeHarvester(bld1.id, 'stealth_worker');
  assert.equal(upgraded, true);
  assert.equal(bld1.specialization, 'stealth_worker');
  assert.equal(bld1.mode, 'stealth_worker');
  assert.equal(worker1.isCloaked, true);
  assert.equal(engine.stealthHarvesterCount, 1);
  assert.equal(engine.colonyResources.food, prevFood - 5);

  // Next stealth upgrade cost should increase to 6!
  assert.equal(getStealthUpgradeCost(engine.stealthHarvesterCount), 6);

  // Trying to modify or re-specialize bld1 should be rejected!
  const changeAttempt = engine.specializeHarvester(bld1.id, 'passive_siphon');
  assert.equal(changeAttempt, false);
  assert.equal(bld1.specialization, 'stealth_worker');

  // Build second Harvester
  const tile2 = engine.mapTiles[1];
  tile2.blocked = false;
  tile2.hasMucus = true;
  const built2 = engine.constructBuilding('harvester', 1, 0);
  assert.equal(built2, true);

  const bld2 = engine.buildings.find((b) => b.id !== bld1.id && b.type === 'harvester')!;
  assert.ok(bld2);
  assert.equal(bld2.specialization, 'none');

  // Next passive upgrade starts at 10
  assert.equal(getPassiveUpgradeCost(engine.passiveHarvesterCount), 10);
  const upgraded2 = engine.specializeHarvester(bld2.id, 'passive_siphon');
  assert.equal(upgraded2, true);
  assert.equal(bld2.specialization, 'passive_siphon');
  assert.equal(engine.passiveHarvesterCount, 1);

  // Next passive upgrade should cost 11!
  assert.equal(getPassiveUpgradeCost(engine.passiveHarvesterCount), 11);

  // Dedicated worker should have disappeared inside building
  const worker2 = engine.ants.find((a) => a.assignedBuildingId === bld2.id);
  assert.equal(worker2, undefined);

  engine.stop();
});

test('A* pathfinding finds path around solid wall block', () => {
  // Create a 10x10 tile grid
  const tiles: MapTile[] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      tiles.push({
        col: c,
        row: r,
        x: c * TILE_SIZE,
        y: r * TILE_SIZE,
        blocked: false,
        hasMucus: false,
        hp: 100,
        maxHp: 100,
        type: 'cleared',
      });
    }
  }

  // Put a vertical wall block between (5, 3) and (5, 7)
  for (let r = 3; r <= 7; r++) {
    tiles[r * MAP_COLS + 5].blocked = true;
  }

  // Path from left of wall (col 3, row 5) to right of wall (col 7, row 5)
  const startX = 3 * TILE_SIZE + 30;
  const startY = 5 * TILE_SIZE + 30;
  const targetX = 7 * TILE_SIZE + 30;
  const targetY = 5 * TILE_SIZE + 30;

  const path = findAStarPath(startX, startY, targetX, targetY, tiles);
  assert.ok(path.length > 0);

  // Verify none of the waypoints are inside the wall
  for (const wp of path) {
    const c = Math.floor(wp.x / TILE_SIZE);
    const r = Math.floor(wp.y / TILE_SIZE);
    assert.equal(tiles[r * MAP_COLS + c].blocked, false);
  }
});

test('calculateContourStep smoothly contours around a wall obstacle', () => {
  const tiles: MapTile[] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      tiles.push({
        col: c,
        row: r,
        x: c * TILE_SIZE,
        y: r * TILE_SIZE,
        blocked: false,
        hasMucus: false,
        hp: 100,
        maxHp: 100,
        type: 'cleared',
      });
    }
  }

  // Block tile immediately to the right
  tiles[5 * MAP_COLS + 6].blocked = true;

  // Step towards right (angle 0)
  const x = 5 * TILE_SIZE + 50;
  const y = 5 * TILE_SIZE + 30;
  const step = 20;

  const result = calculateContourStep(x, y, 0, step, 10, tiles);
  assert.equal(result.moved, true);
  // It should contour (divert from 0)
  assert.notEqual(result.angle, 0);
});

test('Military buildings automatically generate and replenish units upon construction', () => {
  const canvas = {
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

  const engine = new AntColonyEngine(canvas, {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  // Prepare burrow tile with mucus
  const tile = engine.mapTiles[0]; // col 0, row 0
  tile.blocked = false;
  tile.hasMucus = true;

  engine.colonyResources.food = 300;
  const builtChamber = engine.constructBuilding('soldier_chamber', 0, 0);
  assert.equal(builtChamber, true);

  // Check soldier was spawned and assigned
  const soldier = engine.ants.find((a) => a.caste === 'soldier');
  assert.ok(soldier);
  assert.equal(soldier.assignedBuildingId?.startsWith('bld_soldier_chamber'), true);

  // Check building detection with offset click (15px outside center)
  const bld = engine.buildings.find((b) => b.type === 'soldier_chamber')!;
  const detected = engine.getBuildingAtWorld(bld.worldX + 15, bld.worldY + 15, 20);
  assert.ok(detected);
  assert.equal(detected.id, bld.id);

  // Test selecting building units
  engine.selectBuildingUnits(bld.id);
  assert.equal(soldier.selected, true);
  const queen = engine.ants.find((a) => a.caste === 'queen');
  assert.equal(queen?.selected, false);
});

test('Forager Nest: Harvester building is named "Forager Nest" and workers deliver to the nearest nest', () => {
  const canvas = {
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

  const engine = new AntColonyEngine(canvas, {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  }, { mapSize: 'small', mapLayout: 'random' });

  // Prepare 2 burrow tiles with mucus far apart
  const t1 = engine.mapTiles[0]; // (0, 0)
  t1.blocked = false;
  t1.hasMucus = true;

  const t2 = engine.mapTiles[10]; // (10, 0)
  t2.blocked = false;
  t2.hasMucus = true;

  engine.colonyResources.food = 200;
  assert.equal(engine.constructBuilding('harvester', 0, 0), true);
  assert.equal(engine.constructBuilding('harvester', 10, 0), true);

  const nest1 = engine.buildings[0];
  const nest2 = engine.buildings[1];

  // 1. Verify building name is "Forager Nest"
  assert.equal(nest1.name, 'Forager Nest');
  assert.equal(nest2.name, 'Forager Nest');

  // 2. Test getNearestForagerNest finds the closest one
  // Position close to nest2
  const nearestToNest2 = engine.getNearestForagerNest(nest2.worldX + 5, nest2.worldY + 5);
  assert.equal(nearestToNest2?.id, nest2.id);

  // Position close to nest1
  const nearestToNest1 = engine.getNearestForagerNest(nest1.worldX + 5, nest1.worldY + 5);
  assert.equal(nearestToNest1?.id, nest1.id);

  // 3. Worker assigned to nest1 is near nest2 when carrying food:
  // It returns to nest2 (the nearest Forager Nest) and deposits
  const worker = engine.ants.find((a) => a.caste === 'worker' && a.assignedBuildingId === nest1.id);
  assert.ok(worker);

  // Place worker right next to nest2 carrying 10 food
  worker.x = nest2.worldX + 15;
  worker.y = nest2.worldY + 15;
  worker.carryingAmount = 10;
  worker.carryingType = 'food';

  const initialFood = engine.colonyResources.food;

  // Run an engine update tick
  // @ts-expect-error accessing updateAnts for test verification
  engine.updateAnts(0.1);

  // Worker arrives at nest2 (closest) and deposits the 10 food!
  assert.equal(worker.carryingAmount, 0);
  assert.equal(engine.colonyResources.food, initialFood + 10);
});


