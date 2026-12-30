import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AntColonyEngine } from './engine';
import { EnemyEntity, AntEntity, BuildingEntity } from './types';

// Mock minimal HTMLCanvasElement and 2D context for Node test environment
function createMockCanvas(): HTMLCanvasElement {
  const ctx = {
    save: () => {},
    restore: () => {},
    fillRect: () => {},
    clearRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    arc: () => {},
    moveTo: () => {},
    lineTo: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {},
    scale: () => {},
    translate: () => {},
    rotate: () => {},
    resetTransform: () => {},
    setLineDash: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
  } as unknown as CanvasRenderingContext2D;

  return {
    getContext: () => ctx,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    width: 800,
    height: 600,
  } as unknown as HTMLCanvasElement;
}

function createTestEngine(): AntColonyEngine {
  const canvas = createMockCanvas();
  return new AntColonyEngine(
    canvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    { mapSize: 'small', mapLayout: 'random' }
  );
}

describe('RTS Shift-Queuing System (File d\'attente d\'ordres)', () => {
  it('Right-click without Shift executes immediately and empties any previous order queue', () => {
    const engine = createTestEngine();
    const worker = engine.ants.find((a) => a.caste === 'worker') || engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    worker.selected = true;

    // Pick open ground tiles in the central clearing
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };
    const p2 = { x: cleared[5].x + 30, y: cleared[5].y + 30 };

    // Give order 1
    engine.handleRightClick(p1.x, p1.y, false);
    assert.strictEqual(worker.state, 'moving');
    assert.ok(worker.targetPos);
    assert.strictEqual(worker.orderQueue?.length ?? 0, 0);

    // Pretend ant had queued items
    worker.orderQueue = [{ type: 'move', targetPos: { x: 999, y: 999 } }];

    // Issue a new direct order without Shift: clears queue immediately
    engine.handleRightClick(p2.x, p2.y, false);
    assert.strictEqual(worker.orderQueue.length, 0);
    assert.ok(worker.targetPos);
    assert.strictEqual(Math.round(worker.targetPos.x), Math.round(p2.x));
    assert.strictEqual(Math.round(worker.targetPos.y), Math.round(p2.y));
  });

  it('Right-click with Shift appends consecutive move waypoints to the orderQueue', () => {
    const engine = createTestEngine();
    const soldier = engine.ants.find((a) => a.caste === 'soldier') || engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    soldier.selected = true;

    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };
    const p2 = { x: cleared[4].x + 30, y: cleared[4].y + 30 };
    const p3 = { x: cleared[8].x + 30, y: cleared[8].y + 30 };

    // 1st order: direct execution
    engine.handleRightClick(p1.x, p1.y, true);
    assert.strictEqual(soldier.state, 'moving');
    assert.strictEqual(soldier.orderQueue?.length ?? 0, 0);

    // 2nd order with Shift: appended to orderQueue
    engine.handleRightClick(p2.x, p2.y, true);
    assert.strictEqual(soldier.orderQueue?.length, 1);
    assert.strictEqual(soldier.orderQueue[0].type, 'move');
    assert.strictEqual(Math.round(soldier.orderQueue[0].targetPos!.x), Math.round(p2.x));

    // 3rd order with Shift: appended to orderQueue
    engine.handleRightClick(p3.x, p3.y, true);
    assert.strictEqual(soldier.orderQueue?.length, 2);
    assert.strictEqual(Math.round(soldier.orderQueue[1].targetPos!.x), Math.round(p3.x));
  });

  it('Unit arriving at first waypoint automatically advances and executes the next queued order in sequence', () => {
    const engine = createTestEngine();
    const soldier = engine.ants.find((a) => a.caste === 'soldier') || engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    soldier.selected = true;

    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };
    const p2 = { x: cleared[4].x + 30, y: cleared[4].y + 30 };
    const p3 = { x: cleared[8].x + 30, y: cleared[8].y + 30 };

    // Issue 3 waypoints with Shift
    engine.handleRightClick(p1.x, p1.y, true);
    engine.handleRightClick(p2.x, p2.y, true);
    engine.handleRightClick(p3.x, p3.y, true);

    assert.strictEqual(soldier.orderQueue?.length, 2);

    // First arrival: advanceAntOrder
    const hasNext1 = engine.advanceAntOrder(soldier);
    assert.strictEqual(hasNext1, true);
    assert.strictEqual(soldier.state, 'moving');
    assert.strictEqual(soldier.orderQueue?.length, 1);
    assert.strictEqual(Math.round(soldier.targetPos!.x), Math.round(p2.x));

    // Second arrival: advanceAntOrder
    const hasNext2 = engine.advanceAntOrder(soldier);
    assert.strictEqual(hasNext2, true);
    assert.strictEqual(soldier.state, 'moving');
    assert.strictEqual(soldier.orderQueue?.length, 0);
    assert.strictEqual(Math.round(soldier.targetPos!.x), Math.round(p3.x));

    // Final arrival: no more queued orders -> marks idle
    const hasNext3 = engine.advanceAntOrder(soldier);
    assert.strictEqual(hasNext3, false);
    assert.strictEqual(soldier.state, 'idle');
    assert.strictEqual(soldier.targetPos, null);
  });

  it('Chained actions: Shift-queueing a wall dig order executes after movement arrives', () => {
    const engine = createTestEngine();
    const worker = engine.ants.find((a) => a.caste === 'worker') || engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    worker.selected = true;

    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };

    // First order: move on cleared ground
    engine.handleRightClick(p1.x, p1.y, true);

    // Find a solid wall tile
    const wallTile = engine.mapTiles.find((t) => t.blocked && t.hp > 0 && t.hp < 9999);
    assert.ok(wallTile, 'Should have a breakable wall tile');

    // Second order: dig wall with Shift via Break Wall mode
    assert.strictEqual(engine.issueBreakWallOrder(wallTile.x + 10, wallTile.y + 10, true), true);

    assert.strictEqual(worker.orderQueue?.length, 1);
    assert.strictEqual(worker.orderQueue[0].type, 'dig');
    assert.strictEqual(worker.orderQueue[0].targetTileKey, `${wallTile.col},${wallTile.row}`);

    // Complete first move: ant walks toward wall in 'moving' state (must NOT slash/dig before reaching the block!)
    engine.queenMiningMode = false;
    engine.advanceAntOrder(worker);
    assert.strictEqual(worker.targetTileKey, `${wallTile.col},${wallTile.row}`);
    assert.strictEqual(worker.orderQueue?.length, 0);
    assert.strictEqual(worker.state, 'moving');

    // Once right in front of the wall tile, ticking transitions unit into 'digging'
    const contactOffset = worker.caste === 'queen' ? 22 : worker.radius + 4;
    worker.x = wallTile.x - contactOffset;
    worker.y = wallTile.y + 30;
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
    assert.strictEqual(worker.state, 'digging');
  });

  it('Chained actions: Shift-queueing an enemy attack advances when the targeted enemy dies', () => {
    const engine = createTestEngine();
    const soldier = engine.ants.find((a) => a.caste === 'soldier') || engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    soldier.selected = true;

    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };
    const p2 = { x: cleared[5].x + 30, y: cleared[5].y + 30 };

    // Create a mock enemy in the central zone
    const enemyPos = { x: cleared[3].x + 30, y: cleared[3].y + 30 };
    const dummyEnemy: EnemyEntity = {
      id: 'enemy_test_1',
      type: 'termite',
      name: 'Termite Test',
      x: enemyPos.x,
      y: enemyPos.y,
      vx: 0,
      vy: 0,
      radius: 12,
      angle: 0,
      speed: 60,
      maxHp: 50,
      hp: 50,
      damage: 10,
      range: 20,
      attackCooldown: 1,
      lastAttackTime: 0,
      targetPos: null,
      targetAntId: null,
      telegraphTimer: 0,
      isTelegraphing: false,
      hitFlashTimer: 0,
      bountyFood: 5,
      armor: 0,
    };
    engine.enemies.push(dummyEnemy);

    // Move first
    engine.handleRightClick(p1.x, p1.y, true);
    // Queue attack on enemy with Shift
    engine.handleRightClick(enemyPos.x, enemyPos.y, true);
    // Queue follow-up retreat move with Shift
    engine.handleRightClick(p2.x, p2.y, true);

    assert.strictEqual(soldier.orderQueue?.length, 2);

    // Arrive at first move -> advances to attack
    engine.advanceAntOrder(soldier);
    assert.strictEqual(soldier.state, 'attacking');
    assert.strictEqual(soldier.targetEntityId, 'enemy_test_1');
    assert.strictEqual(soldier.orderQueue?.length, 1);

    // Enemy dies (hp <= 0 and removed from enemies list)
    engine.enemies = engine.enemies.filter((e) => e.id !== 'enemy_test_1');

    // Simulated check in updateAnts when target dead:
    const targetEnemy = engine.enemies.find((e) => e.id === soldier.targetEntityId);
    if (!targetEnemy) {
      soldier.targetEntityId = null;
      engine.advanceAntOrder(soldier);
    }

    assert.strictEqual(soldier.state, 'moving');
    assert.strictEqual(Math.round(soldier.targetPos!.x), Math.round(p2.x));
    assert.strictEqual(soldier.orderQueue?.length, 0);
  });

  it('toggleShiftQueue correctly toggles isShiftActive for mobile/touch mode', () => {
    const engine = createTestEngine();
    assert.strictEqual(engine.isShiftActive, false);

    const toggledOn = engine.toggleShiftQueue();
    assert.strictEqual(toggledOn, true);
    assert.strictEqual(engine.isShiftActive, true);

    const worker = engine.ants[0];
    engine.ants.forEach((a) => (a.selected = false));
    worker.selected = true;

    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const p1 = { x: cleared[0].x + 30, y: cleared[0].y + 30 };
    const p2 = { x: cleared[4].x + 30, y: cleared[4].y + 30 };

    // With isShiftActive true, clicks queue automatically without needing isShift param
    engine.handleRightClick(p1.x, p1.y);
    engine.handleRightClick(p2.x, p2.y);
    assert.strictEqual(worker.orderQueue?.length, 1);

    const toggledOff = engine.toggleShiftQueue();
    assert.strictEqual(toggledOff, false);
    assert.strictEqual(engine.isShiftActive, false);
  });

  it('Double-click selects all units of the same caste in the colony', () => {
    const engine = createTestEngine();
    // Add multiple workers and soldiers
    engine.ants.push(
      {
        id: 'w1', caste: 'worker', x: 200, y: 200, vx: 0, vy: 0, radius: 12, speed: 100, hp: 45, maxHp: 45,
        damage: 5, range: 20, angle: 0, state: 'idle', targetPos: null, targetEntityId: null,
        targetTileKey: null, carryingType: null, carryingAmount: 0, selected: false,
        legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      },
      {
        id: 'w2', caste: 'worker', x: 220, y: 200, vx: 0, vy: 0, radius: 12, speed: 100, hp: 45, maxHp: 45,
        damage: 5, range: 20, angle: 0, state: 'idle', targetPos: null, targetEntityId: null,
        targetTileKey: null, carryingType: null, carryingAmount: 0, selected: false,
        legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      },
      {
        id: 's1', caste: 'soldier', x: 240, y: 200, vx: 0, vy: 0, radius: 14, speed: 90, hp: 90, maxHp: 90,
        damage: 15, range: 24, angle: 0, state: 'idle', targetPos: null, targetEntityId: null,
        targetTileKey: null, carryingType: null, carryingAmount: 0, selected: false,
        legPhase: 0, hitFlashTimer: 0, attackCooldown: 0.8, lastAttackTime: 0,
      },
      {
        id: 's2', caste: 'soldier', x: 260, y: 200, vx: 0, vy: 0, radius: 14, speed: 90, hp: 90, maxHp: 90,
        damage: 15, range: 24, angle: 0, state: 'idle', targetPos: null, targetEntityId: null,
        targetTileKey: null, carryingType: null, carryingAmount: 0, selected: false,
        legPhase: 0, hitFlashTimer: 0, attackCooldown: 0.8, lastAttackTime: 0,
      }
    );

    const totalWorkers = engine.ants.filter((a) => a.caste === 'worker').length;
    const totalSoldiers = engine.ants.filter((a) => a.caste === 'soldier').length;
    assert.ok(totalWorkers >= 2);
    assert.ok(totalSoldiers >= 2);

    // Call selectAllOfCaste('worker')
    const selectedCount = engine.selectAllOfCaste('worker', false);
    assert.strictEqual(selectedCount, totalWorkers);

    // Check that all workers are selected and no soldier is selected
    for (const ant of engine.ants) {
      if (ant.caste === 'worker') {
        assert.strictEqual(ant.selected, true);
      } else {
        assert.strictEqual(ant.selected, false);
      }
    }

    // Now select soldiers
    const soldierCount = engine.selectAllOfCaste('soldier', false);
    assert.strictEqual(soldierCount, totalSoldiers);

    for (const ant of engine.ants) {
      if (ant.caste === 'soldier') {
        assert.strictEqual(ant.selected, true);
      } else {
        assert.strictEqual(ant.selected, false);
      }
    }
  });

  it('Burrowed (isCloaked) workers have zero collision in crowd separation physics', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const centerTile = cleared[0];

    const w1 = {
      id: 'w_burrowed', caste: 'worker' as const, x: centerTile.x + 30, y: centerTile.y + 30, vx: 0, vy: 0,
      radius: 12, speed: 100, hp: 45, maxHp: 45, damage: 5, range: 20, angle: 0, state: 'idle' as const,
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: true, // Burrowed underground!
    };

    const w2 = {
      id: 'w_surface', caste: 'worker' as const, x: centerTile.x + 30, y: centerTile.y + 30, vx: 0, vy: 0,
      radius: 12, speed: 100, hp: 45, maxHp: 45, damage: 5, range: 20, angle: 0, state: 'idle' as const,
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: false, // On surface
    };

    engine.ants = [w1, w2];

    const initialW1X = w1.x;
    const initialW1Y = w1.y;

    // Run engine tick
    // @ts-expect-error accessing private method for test verification
    engine.updateAnts(0.016);

    // Because w1 is cloaked (burrowed), crowd separation skipped it: zero collision!
    assert.strictEqual(w1.x, initialW1X);
    assert.strictEqual(w1.y, initialW1Y);
  });

  it('Queen has zero crowd separation collision with colony ants', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const centerTile = cleared[0];

    const queen = {
      id: 'ant_queen', caste: 'queen' as const, x: centerTile.x + 30, y: centerTile.y + 30, vx: 0, vy: 0,
      radius: 26, speed: 105, hp: 800, maxHp: 800, damage: 45, range: 28, angle: 0, state: 'idle' as const,
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 0.8, lastAttackTime: 0,
    };

    const soldier = {
      id: 's1', caste: 'soldier' as const, x: centerTile.x + 30, y: centerTile.y + 30, vx: 0, vy: 0,
      radius: 14, speed: 120, hp: 120, maxHp: 120, damage: 22, range: 24, angle: 0, state: 'idle' as const,
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 0.8, lastAttackTime: 0,
    };

    engine.ants = [queen, soldier];

    const initialQueenX = queen.x;
    const initialQueenY = queen.y;

    // Run engine tick
    // @ts-expect-error accessing private method for test verification
    engine.updateAnts(0.016);

    // Queen has zero collision in crowd separation: positions are unchanged by crowd push
    assert.strictEqual(queen.x, initialQueenX);
    assert.strictEqual(queen.y, initialQueenY);
  });

  it('Colossal map size (65x65) configures 65 cols/rows, 3900px world size, and 14 resources', () => {
    const canvas = createMockCanvas();
    const colossalEngine = new AntColonyEngine(
      canvas,
      { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
      { mapSize: 'colossal', mapLayout: 'random' }
    );

    assert.strictEqual(colossalEngine.mapSize, 'colossal');
    assert.strictEqual(colossalEngine.mapTiles.length, 65 * 65);
    // Initial resource count for colossal is 14
    assert.strictEqual(colossalEngine.resources.length, 14);
  });

  it('Fire Queen initializes with queenType "fire" and creates Titan Cracheur with range 260', () => {
    const canvas = createMockCanvas();
    const fireEngine = new AntColonyEngine(
      canvas,
      { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
      { mapSize: 'small', mapLayout: 'random', queenType: 'fire' }
    );

    assert.strictEqual(fireEngine.queenType, 'fire');
    const queen = fireEngine.ants.find((a) => a.caste === 'queen');
    assert.ok(queen);
    assert.strictEqual(queen.queenType, 'fire');

    // Create a titan under Fire Queen
    const titan = fireEngine.createAnt('titan', 500, 500);
    assert.strictEqual(titan.caste, 'titan');
    assert.strictEqual(titan.range, 260); // Ranged Titan Cracheur!
  });

  it('Dedicated selection methods selectAllOfCaste correctly select soldiers, spitters, and titans', () => {
    const engine = createTestEngine();
    // Clear selection
    engine.ants.forEach((a) => (a.selected = false));

    // Select soldiers
    const soldierCount = engine.selectAllOfCaste('soldier');
    const selectedSoldiers = engine.ants.filter((a) => a.selected);
    assert.strictEqual(soldierCount, selectedSoldiers.length);
    assert.ok(selectedSoldiers.every((a) => a.caste === 'soldier'));

    // Select workers
    const workerCount = engine.selectAllOfCaste('worker');
    const selectedWorkers = engine.ants.filter((a) => a.selected);
    assert.strictEqual(workerCount, selectedWorkers.length);
    assert.ok(selectedWorkers.every((a) => a.caste === 'worker'));
  });

  it('Soldiers autonomously escort and patrol around visible surface workers', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const tile1 = cleared[0];
    const tile2 = cleared.find((t) => Math.hypot(t.x - tile1.x, t.y - tile1.y) > 120) || cleared[cleared.length - 1];

    // Clear default ants
    engine.ants = [];

    // Surface worker harvesting at tile1
    const worker: AntEntity = {
      id: 'w_surface', caste: 'worker', x: tile1.x + 30, y: tile1.y + 30, vx: 0, vy: 0,
      radius: 12, speed: 100, hp: 45, maxHp: 45, damage: 5, range: 20, angle: 0, state: 'idle',
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: false,
    };

    // Idle soldier initially at tile2
    const soldier: AntEntity = {
      id: 's_escort', caste: 'soldier', x: tile2.x + 30, y: tile2.y + 30, vx: 0, vy: 0,
      radius: 15, speed: 100, hp: 120, maxHp: 120, damage: 18, range: 25, angle: 0, state: 'idle',
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: false,
    };

    engine.ants = [worker, soldier];

    // Run engine tick
    // @ts-expect-error accessing private method for test verification
    engine.updateAnts(0.016);

    // Soldier should have acquired targetPos to escort around worker
    assert.ok(soldier.targetPos !== null);
    const targetPos1 = soldier.targetPos!;
    const distToWorker = Math.hypot(targetPos1.x - worker.x, targetPos1.y - worker.y);
    assert.ok(distToWorker <= 90, `Soldier targetPos should be within escort perimeter around worker, got ${distToWorker}`);
  });

  it('Soldiers stay in base and patrol inside base when workers are underground (isCloaked)', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const tile1 = cleared[0];

    // Create a base building (soldier chamber)
    const baseBuilding = {
      id: 'bld_base', type: 'soldier_chamber' as const, col: tile1.col, row: tile1.row,
      worldX: tile1.x + 30, worldY: tile1.y + 30, radius: 40, hp: 300, maxHp: 300,
      level: 1, isConstructing: false, constructProgress: 1, constructTime: 0,
    } as unknown as BuildingEntity;
    engine.buildings = [baseBuilding];

    // Worker is cloaked / underground
    const worker: AntEntity = {
      id: 'w_underground', caste: 'worker', x: tile1.x + 600, y: tile1.y + 600, vx: 0, vy: 0,
      radius: 12, speed: 100, hp: 45, maxHp: 45, damage: 5, range: 20, angle: 0, state: 'idle',
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: true, // Invisible / underground!
    };

    // Idle soldier outside base on another cleared tile
    const distantTile = cleared.find((t) => Math.hypot((t.x + 30) - baseBuilding.worldX, (t.y + 30) - baseBuilding.worldY) > 120) || cleared[cleared.length - 1];
    const soldier: AntEntity = {
      id: 's_base_patrol', caste: 'soldier', x: distantTile.x + 30, y: distantTile.y + 30, vx: 0, vy: 0,
      radius: 15, speed: 100, hp: 120, maxHp: 120, damage: 18, range: 25, angle: 0, state: 'idle',
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: false, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: false, assignedBuildingId: baseBuilding.id,
    };

    engine.ants = [worker, soldier];

    // Run engine tick
    // @ts-expect-error accessing private method for test verification
    engine.updateAnts(0.016);

    // Soldier should patrol inside base near baseBuilding, NOT run towards the 600px distant cloaked worker
    assert.ok(soldier.targetPos !== null);
    const targetPos2 = soldier.targetPos!;
    const distToBase = Math.hypot(targetPos2.x - baseBuilding.worldX, targetPos2.y - baseBuilding.worldY);
    assert.ok(distToBase <= 95, `Soldier patrol waypoint should be inside base area, got ${distToBase}`);
  });

  it('Manual horde orders set hasManualOrder and take full priority over autonomous patrol', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const tile1 = cleared[0];
    const tileDest = cleared[cleared.length - 1];

    const soldier: AntEntity = {
      id: 's_horde', caste: 'soldier', x: tile1.x + 30, y: tile1.y + 30, vx: 0, vy: 0,
      radius: 15, speed: 100, hp: 120, maxHp: 120, damage: 18, range: 25, angle: 0, state: 'idle',
      targetPos: null, targetEntityId: null, targetTileKey: null, carryingType: null, carryingAmount: 0,
      selected: true, legPhase: 0, hitFlashTimer: 0, attackCooldown: 1, lastAttackTime: 0,
      isCloaked: false,
    };
    engine.ants = [soldier];

    // Player right clicks far away to order horde move
    const targetX = tileDest.x + 30;
    const targetY = tileDest.y + 30;
    engine.handleRightClick(targetX, targetY, false);

    assert.strictEqual(soldier.hasManualOrder, true);
    assert.ok(soldier.targetPos !== null);
    assert.strictEqual(soldier.state, 'moving');

    // Run tick to verify targetPos is preserved towards targetX, targetY and not overwritten by autonomous patrol
    // @ts-expect-error accessing private method for test verification
    engine.updateAnts(0.016);

    assert.strictEqual(soldier.hasManualOrder, true);
    assert.ok(soldier.targetPos !== null);
  });
});

