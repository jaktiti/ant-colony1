/**
 * End-to-end simulation unit tests for Spitter Form 1 -> Heavy Artillery Spitter (Form 2)
 * Egg Cocoon metamorphosis, heavy mortar splash combat, and Form 1 base respawn on death.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine } from './engine';
import {
  HEAVY_SPITTER_HP_BONUS,
  HEAVY_SPITTER_MORPH_COST,
  HEAVY_SPITTER_MORPH_DURATION,
  HEAVY_SPITTER_RANGE_BONUS,
} from './rules';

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

function setupEngineWithSpitterDen() {
  const engine = new AntColonyEngine(
    createMockCanvas(),
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    { mapSize: 'small', mapLayout: 'random' }
  );

  // Clear a 2x1 mucus strip for Spitter Hatchery
  for (let c = 0; c <= 4; c++) {
    const t = engine.mapTiles[c];
    t.blocked = false;
    t.hasMucus = true;
  }

  engine.colonyResources.food = 400;
  assert.equal(engine.constructBuilding('spitter_den', 0, 0), true);

  const den = engine.buildings.find((b) => b.type === 'spitter_den')!;
  assert.ok(den, 'Spitter Den should exist');

  const spitter = engine.ants.find(
    (a) => a.caste === 'spitter' && a.assignedBuildingId === den.id
  )!;
  assert.ok(spitter, 'Spitter Den should spawn initial Form 1 Spitter');
  assert.equal(spitter.spitterForm, 'base');

  return { engine, den, spitter };
}

test('Spitter mutates via Egg Cocoon into Heavy Artillery Spitter with boosted stats and respawns as Form 1 base on death', () => {
  const { engine, den, spitter } = setupEngineWithSpitterDen();

  const baseMaxHp = spitter.maxHp;
  const baseRange = spitter.range;
  const baseDamage = spitter.damage;
  const foodBefore = engine.colonyResources.food;

  // Start mutation into Heavy Artillery Spitter (80 N, 4.0s cocoon)
  assert.equal(engine.morphSpitterToHeavy(spitter.id), true);
  assert.equal(engine.colonyResources.food, foodBefore - HEAVY_SPITTER_MORPH_COST);
  assert.equal(spitter.isMorphing, true);
  assert.equal(spitter.morphDuration, HEAVY_SPITTER_MORPH_DURATION);
  assert.equal(spitter.spitterForm, 'base');

  // Cannot double-morph while already in cocoon
  assert.equal(engine.morphSpitterToHeavy(spitter.id), false);

  // Mid-mutation (2.0s): still inside Egg Cocoon & stationary
  // @ts-expect-error deterministic simulation tick
  engine.updateAnts(2.0);
  assert.equal(spitter.isMorphing, true);
  assert.ok((spitter.morphTimer ?? 0) > 1.8 && (spitter.morphTimer ?? 0) < 2.2);
  assert.equal(spitter.spitterForm, 'base');

  // Complete mutation (+2.1s -> total 4.1s >= 4.0s)
  // @ts-expect-error deterministic simulation tick
  engine.updateAnts(2.1);
  assert.equal(spitter.isMorphing, false);
  assert.equal(spitter.spitterForm, 'heavy');
  assert.equal(spitter.maxHp, baseMaxHp + HEAVY_SPITTER_HP_BONUS);
  assert.equal(spitter.range, baseRange + HEAVY_SPITTER_RANGE_BONUS);
  assert.ok(spitter.damage > baseDamage * 1.5, 'Heavy Spitter damage must be substantially higher');
  assert.ok((spitter.lastMorphCompleteTime ?? 0) > 0, 'Hatch timestamp must be stamped for 3D hatch flash');

  // Cannot morph an already Heavy Spitter
  assert.equal(engine.morphSpitterToHeavy(spitter.id), false);

  // Kill the Heavy Artillery Spitter -> Spitter Den must incubate & respawn a BASE Form 1 Spitter!
  spitter.hp = 0;
  // @ts-expect-error deterministic simulation tick
  engine.updateAnts(0.1);
  assert.equal(
    engine.ants.some((a) => a.id === spitter.id),
    false,
    'Dead Heavy Spitter should be removed'
  );

  // Tick 5.0s -> Den should be actively incubating an Acid Egg (unitRespawnTimer > 0)
  // @ts-expect-error deterministic simulation tick
  engine.updateBuildings(5.0);
  assert.ok((den.unitRespawnTimer ?? 0) > 0, 'Den should be incubating replacement Spitter egg');

  // Tick another 5.5s -> Den hatches a fresh Form 1 Base Spitter
  // @ts-expect-error deterministic simulation tick
  engine.updateBuildings(5.5);
  const replacement = engine.ants.find(
    (a) => a.caste === 'spitter' && a.assignedBuildingId === den.id
  );
  assert.ok(replacement, 'Spitter Den must respawn a replacement Spitter');
  assert.equal(
    replacement!.spitterForm,
    'base',
    'Respawned Spitter after Heavy Artillery death MUST revert to base Form 1 so player must mutate again'
  );

  engine.stop();
});

test('morphSelectedSpittersToHeavy morphs selected base Spitters and respects food budget', () => {
  const { engine, spitter } = setupEngineWithSpitterDen();

  spitter.selected = true;
  engine.colonyResources.food = HEAVY_SPITTER_MORPH_COST - 1;
  assert.equal(engine.morphSelectedSpittersToHeavy(), 0);
  assert.equal(spitter.isMorphing, false);

  engine.colonyResources.food = HEAVY_SPITTER_MORPH_COST;
  assert.equal(engine.morphSelectedSpittersToHeavy(), 1);
  assert.equal(spitter.isMorphing, true);
  assert.equal(engine.colonyResources.food, 0);

  engine.stop();
});
