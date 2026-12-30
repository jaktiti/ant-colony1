/**
 * Unit tests for orphaned Forager Worker behavior when a Forager Nest is destroyed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine } from './engine';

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

function setupEngineWithTwoNests() {
  const engine = new AntColonyEngine(
    createMockCanvas(),
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    { mapSize: 'small', mapLayout: 'random' }
  );

  // Clear first row tiles with mucus so two Forager Nests can be built cleanly with open walk path
  for (let c = 0; c <= 6; c++) {
    const t = engine.mapTiles[c];
    t.blocked = false;
    t.hasMucus = true;
  }

  engine.colonyResources.food = 300;
  assert.equal(engine.constructBuilding('harvester', 0, 0), true);
  assert.equal(engine.constructBuilding('harvester', 4, 0), true);

  const nest1 = engine.buildings.find((b) => b.gridX === 0 && b.gridY === 0)!;
  const nest2 = engine.buildings.find((b) => b.gridX === 4 && b.gridY === 0)!;
  assert.ok(nest1);
  assert.ok(nest2);

  const worker1 = engine.ants.find((a) => a.caste === 'worker' && a.assignedBuildingId === nest1.id)!;
  const worker2 = engine.ants.find((a) => a.caste === 'worker' && a.assignedBuildingId === nest2.id)!;
  assert.ok(worker1);
  assert.ok(worker2);

  return { engine, nest1, nest2, worker1, worker2 };
}

test('Orphaned worker carrying food delivers to another alive Forager Nest and then dies', () => {
  const { engine, nest1, nest2, worker1 } = setupEngineWithTwoNests();

  // Give worker1 carried food and place her near nest2
  worker1.carryingAmount = 12;
  worker1.carryingType = 'food';
  worker1.x = nest2.worldX - 42;
  worker1.y = nest2.worldY;

  const foodBefore = engine.colonyResources.food;

  // Destroy worker1's home nest1 while nest2 is still alive
  engine.destroyBuilding(nest1);

  // Worker1 must still be alive right after nest1 destruction because she is carrying food & nest2 exists
  assert.ok(engine.ants.some((a) => a.id === worker1.id), 'Orphaned carrying worker should stay alive to deliver food');

  // Tick until worker1 reaches nest2, deposits, and dies
  for (let step = 0; step < 30; step++) {
    // @ts-expect-error accessing updateAnts for deterministic test
    engine.updateAnts(0.1);
    if (!engine.ants.some((a) => a.id === worker1.id)) break;
  }

  assert.equal(
    engine.ants.some((a) => a.id === worker1.id),
    false,
    'Worker must die immediately after depositing carried food at another Forager Nest'
  );
  assert.equal(
    engine.colonyResources.food,
    foodBefore + 12,
    'Carried food must be credited upon final delivery before death'
  );

  engine.stop();
});

test('Orphaned worker carrying NO food dies immediately when her Forager Nest is destroyed', () => {
  const { engine, nest1, worker1 } = setupEngineWithTwoNests();

  worker1.carryingAmount = 0;
  worker1.carryingType = null;

  engine.destroyBuilding(nest1);

  assert.equal(
    engine.ants.some((a) => a.id === worker1.id),
    false,
    'Empty worker must die immediately when her Forager Nest is destroyed'
  );

  engine.stop();
});

test('Worker carrying food dies immediately when the LAST Forager Nest is destroyed', () => {
  const { engine, nest1, nest2, worker1, worker2 } = setupEngineWithTwoNests();

  // Destroy nest2 first while worker2 is empty
  worker2.carryingAmount = 0;
  engine.destroyBuilding(nest2);
  assert.equal(engine.ants.some((a) => a.id === worker2.id), false);

  // Now worker1 is carrying food, and nest1 is the ONLY remaining Forager Nest
  worker1.carryingAmount = 15;
  worker1.carryingType = 'food';
  const foodBefore = engine.colonyResources.food;

  engine.destroyBuilding(nest1);

  assert.equal(
    engine.ants.some((a) => a.id === worker1.id),
    false,
    'Worker must die immediately even with food when no other Forager Nest remains'
  );
  assert.equal(
    engine.colonyResources.food,
    foodBefore,
    'Undelivered food must not be credited when no Forager Nest remains'
  );

  engine.stop();
});

test('Orphaned worker carrying food en route to another Forager Nest dies immediately if that last nest is also destroyed', () => {
  const { engine, nest1, nest2, worker1 } = setupEngineWithTwoNests();

  // Worker1 carries food and is some distance from nest2
  worker1.carryingAmount = 10;
  worker1.carryingType = 'food';
  worker1.x = nest1.worldX + 20;
  worker1.y = nest1.worldY;

  const foodBefore = engine.colonyResources.food;

  // Destroy home nest1: worker1 survives and begins walking to nest2
  engine.destroyBuilding(nest1);
  assert.ok(engine.ants.some((a) => a.id === worker1.id));

  // Take 1 step toward nest2 (not arrived yet)
  // @ts-expect-error accessing updateAnts for deterministic test
  engine.updateAnts(0.05);
  assert.ok(engine.ants.some((a) => a.id === worker1.id));

  // Now destroy the last remaining Forager Nest (nest2) mid-flight!
  engine.destroyBuilding(nest2);

  assert.equal(
    engine.ants.some((a) => a.id === worker1.id),
    false,
    'Orphaned worker en route with food must die immediately once no Forager Nest remains'
  );
  assert.equal(engine.colonyResources.food, foodBefore);

  engine.stop();
});
