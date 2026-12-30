import { describe, it } from 'node:test';
import assert from 'node:assert';
import { AntColonyEngine, CONTROL_GROUP_SLOTS, MAX_CONTROL_GROUPS, isValidControlGroupSlot } from './engine';
import { BUILDING_CONFIGS } from './rules';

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
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    style: { cursor: 'default' },
    width: 1280,
    height: 800,
  } as unknown as HTMLCanvasElement;
}

function createTestEngine(): AntColonyEngine {
  return new AntColonyEngine(
    createMockCanvas(),
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    { mapSize: 'small', mapLayout: 'random' }
  );
}

describe('Upgraded RTS Controls & Hotkeys', () => {
  it('KeyA and KeyD do not conflict with camera panning (not handled as ability/selection hotkeys)', () => {
    const engine = createTestEngine();
    engine.ants.forEach((a) => (a.selected = false));

    const handledA = engine.handleHotKey('KeyA');
    const handledD = engine.handleHotKey('KeyD');

    assert.strictEqual(handledA, false, 'KeyA should stay exclusively for left camera pan');
    assert.strictEqual(handledD, false, 'KeyD should stay exclusively for right camera pan');
    assert.strictEqual(engine.ants.some((a) => a.selected), false);
  });

  it('KeyF selects all combat army units and KeyX stops selected units cleanly', () => {
    const engine = createTestEngine();
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const dest = { x: cleared[0].x + 30, y: cleared[0].y + 30 };

    // Add a soldier and select all army via KeyF
    const soldier = engine.createAnt('soldier', dest.x + 60, dest.y + 60);
    engine.ants.push(soldier);
    engine.ants.forEach((a) => (a.selected = false));

    const handledF = engine.handleHotKey('KeyF');
    assert.strictEqual(handledF, true);
    assert.strictEqual(soldier.selected, true);

    // Issue movement & queued waypoint
    engine.handleRightClick(dest.x, dest.y, false);
    engine.handleRightClick(dest.x + 40, dest.y, true);
    assert.strictEqual(soldier.state, 'moving');
    assert.strictEqual(soldier.hasManualOrder, true);
    assert.strictEqual(soldier.orderQueue?.length, 1);

    // Stop via KeyX
    const handledX = engine.handleHotKey('KeyX');
    assert.strictEqual(handledX, true);
    assert.strictEqual(soldier.state, 'idle');
    assert.strictEqual(soldier.targetPos, null);
    assert.strictEqual(soldier.hasManualOrder, false);
    assert.strictEqual(soldier.orderQueue?.length, 0);
  });

  it('Building hotkeys activate buildMode and cancelBuildMode clears it cleanly', () => {
    const engine = createTestEngine();
    engine.colonyResources.food = 300;
    assert.strictEqual(engine.buildMode, null);

    // Press B -> Forager Nest (harvester)
    assert.strictEqual(engine.handleHotKey('KeyB'), true);
    assert.strictEqual(engine.buildMode, 'harvester');

    // cancelBuildMode returns true and clears buildMode
    assert.strictEqual(engine.cancelBuildMode(), true);
    assert.strictEqual(engine.buildMode, null);
    assert.strictEqual(engine.cancelBuildMode(), false);
  });

  it('Shift-keep-buildMode keeps buildMode active after placing a building when food suffices', () => {
    const engine = createTestEngine();
    engine.colonyResources.food = 250;
    const clearedTile = engine.mapTiles.find((t) => !t.blocked);
    assert.ok(clearedTile, 'Should find a cleared tile');
    clearedTile.hasMucus = true;

    engine.setBuildMode('harvester');
    const placed = engine.constructBuilding('harvester', clearedTile.col, clearedTile.row, true);
    assert.strictEqual(placed, true);
    // 250 - 50 = 200 >= 50 -> stays in harvester buildMode for rapid placement
    assert.strictEqual(engine.buildMode, 'harvester');
  });

  it('issueOrderAtWorld auto-selects Queen when nothing is selected and dispatches move order (Minimap right-click)', () => {
    const engine = createTestEngine();
    engine.ants.forEach((a) => (a.selected = false));
    const cleared = engine.mapTiles.filter((t) => !t.blocked);
    const target = { x: cleared[0].x + 30, y: cleared[0].y + 30 };

    engine.issueOrderAtWorld(target.x, target.y, false);
    const queen = engine.ants.find((a) => a.caste === 'queen');
    assert.ok(queen);
    assert.strictEqual(queen.selected, true);
    assert.strictEqual(queen.state, 'moving');
    assert.ok(queen.targetPos);
  });

  it('Camera allows scrolling at least 3 blocks (180px) past the bottom of the map for the HUD', () => {
    const engine = createTestEngine();
    engine.cameraZoom = 1;
    // Try pushing camera far past the bottom edge
    engine.cameraY = engine.worldHeight + 5000;
    (engine as any).clampCamera();

    // Viewport height is 800 on mock canvas -> standard maxY would be worldHeight - 800
    const standardMaxY = engine.worldHeight - 800;
    assert.ok(
      engine.cameraY >= standardMaxY + 180,
      `Expected cameraY (${engine.cameraY}) to allow >= 180px (3 blocks) extra downward scroll past standardMaxY (${standardMaxY})`
    );
  });

  it('Queen walks to construction blueprint to build and refunds 100% food if cancelled', () => {
    const engine = createTestEngine();
    engine.colonyResources.food = 200;
    const queen = engine.ants.find((a) => a.caste === 'queen')!;
    assert.ok(queen);

    // Clear an open strip and place mucus far from the Queen
    const targetCol = engine.centerMinCol;
    const targetRow = engine.centerMinRow;
    const targetTile = engine.getTile(targetCol, targetRow)!;
    targetTile.blocked = false;
    targetTile.type = 'cleared';
    targetTile.hasMucus = true;

    // Put Queen far away on the opposite side of the clearing
    queen.x = (engine.centerMaxCol + 0.5) * 60;
    queen.y = (engine.centerMaxRow + 0.5) * 60;

    // 1. Order Queen to build a Forager Nest
    const cost = BUILDING_CONFIGS.harvester.costFood;
    const ordered = engine.orderQueenToBuild('harvester', targetCol, targetRow, false);
    assert.strictEqual(ordered, true);
    assert.strictEqual(engine.colonyResources.food, 200 - cost, 'Food should be reserved immediately when placing blueprint');
    assert.strictEqual(engine.pendingBuilds.length, 1, 'Blueprint should be queued while Queen walks');
    assert.strictEqual(engine.buildings.length, 0, 'Building should NOT spawn instantly before Queen arrives');
    assert.strictEqual(queen.commandMode, 'build');

    // 2. Cancel via Stop -> refunds 100% food
    engine.ants.forEach((a) => (a.selected = a.id === queen.id));
    engine.stopSelectedUnits();
    assert.strictEqual(engine.pendingBuilds.length, 0, 'Pending build should cancel cleanly');
    assert.strictEqual(engine.colonyResources.food, 200, 'Cancelling pending build must refund 100% food');

    // 3. Re-order and move Queen close to site -> starts synchronized 5-second staged construction
    assert.strictEqual(engine.orderQueenToBuild('harvester', targetCol, targetRow, false), true);
    queen.x = targetTile.x + 30 + 20;
    queen.y = targetTile.y + 30;
    (engine as any).updateAnts(0.05);
    assert.strictEqual(engine.pendingBuilds.length, 0, 'Pending build should be consumed upon Queen arrival');
    assert.strictEqual(engine.buildings.length, 1, 'Building must begin constructing when Queen arrives');
    const nest = engine.buildings[0];
    assert.strictEqual(nest.type, 'harvester');
    assert.strictEqual(nest.isConstructing, true, 'Harvest Nest must enter 5-second staged construction');
    assert.strictEqual(nest.constructionDuration, 5.0, 'Harvest Nest construction must last 5.0 seconds');
    assert.strictEqual(queen.lastBuildDuration, 5.0, 'Queen bio-weaving animation must match 5.0 seconds');

    // Mid-construction (2.5s): progress ~50%, worker not spawned yet
    (engine as any).updateBuildings(2.5);
    assert.strictEqual(nest.isConstructing, true);
    assert.ok((nest.constructionProgress ?? 0) >= 0.49 && (nest.constructionProgress ?? 0) <= 0.51);
    assert.strictEqual(nest.spawnedUnitIds.length, 0, 'Worker should wait until 5s construction finishes');

    // Complete construction (another 2.6s): isConstructing = false, worker emerges
    (engine as any).updateBuildings(2.6);
    assert.strictEqual(nest.isConstructing, false);
    assert.strictEqual(nest.constructionProgress, 1);
    assert.strictEqual(nest.spawnedUnitIds.length, 1, 'Dedicated forager worker should emerge at 5s completion');
  });

  it('ALL units (Queen, Soldier, Harvester Worker, Temp Guard) can be pulled out of combat immediately', () => {
    const engine = createTestEngine();
    const cx = engine.worldWidth / 2;
    const cy = engine.worldHeight / 2;

    // Spawn a Forager Nest so we can test an assigned harvester worker too
    const nestCol = Math.floor(cx / 60);
    const nestRow = Math.floor(cy / 60);
    const nestTile = engine.getTile(nestCol, nestRow)!;
    nestTile.hasMucus = true;
    engine.colonyResources.food = 200;
    engine.constructBuilding('harvester', nestCol, nestRow, false);
    const worker = engine.ants.find((a) => a.caste === 'worker' && a.assignedBuildingId)!;
    assert.ok(worker, 'Assigned harvester worker should exist');

    const queen = engine.ants.find((a) => a.caste === 'queen')!;
    const soldier = engine.createAnt('soldier', cx, cy);
    const guard = engine.createAnt('temp_guard', cx, cy);
    guard.tempLifetime = 20;
    engine.ants.push(soldier, guard);

    // Position all 4 units right next to an enemy inside aggro & melee range
    const enemy = {
      id: 'combat_enemy',
      type: 'termite' as const,
      name: 'Termite',
      x: cx + 18,
      y: cy,
      vx: 0,
      vy: 0,
      radius: 10,
      angle: Math.PI,
      speed: 70,
      maxHp: 200,
      hp: 200,
      damage: 5,
      range: 25,
      visionRange: 220,
      attackCooldown: 1,
      lastAttackTime: 0,
      targetPos: null,
      targetAntId: null,
      targetBuildingId: null,
      spottedTargetType: null,
      telegraphTimer: 0,
      isTelegraphing: false,
      hitFlashTimer: 0,
      bountyFood: 10,
      armor: 0,
    };
    engine.enemies = [enemy as any];

    for (const u of [queen, soldier, worker, guard]) {
      u.x = cx;
      u.y = cy;
      u.state = 'attacking';
      u.targetEntityId = enemy.id;
      u.selected = true;
    }

    // Command strict retreat / disengage to the left (away from enemy)
    const retreatX = cx - 180;
    const retreatY = cy;
    engine.issueMoveDisengageOrder(retreatX, retreatY, false);

    // Simulate 15 frames (0.75s)
    for (let step = 0; step < 15; step++) {
      (engine as any).updateAnts(0.05);
    }

    for (const u of [queen, soldier, worker, guard]) {
      assert.strictEqual(u.commandMode, 'move', `${u.caste} must stay in strict disengage move mode`);
      assert.strictEqual(u.targetEntityId, null, `${u.caste} must NOT re-lock onto nearby enemy while disengaging`);
      assert.ok(u.x < cx - 15, `${u.caste} must physically move away from enemy (x=${u.x}, start=${cx})`);
    }
  });

  it('StarCraft II controls: Attack-Move (Q), Hold Position (H), Patrol (P), Control Groups (Ctrl+1..5), and Tab subgroup', () => {
    const engine = createTestEngine();
    const cx = engine.worldWidth / 2;
    const cy = engine.worldHeight / 2;

    const soldier = engine.createAnt('soldier', cx, cy);
    const spitter = engine.createAnt('spitter', cx + 10, cy);
    engine.ants.push(soldier, spitter);

    // 1. Control Groups: Ctrl+1 binds Soldier + Spitter; pressing 1 recalls them
    engine.ants.forEach((a) => (a.selected = a.id === soldier.id || a.id === spitter.id));
    engine.assignControlGroup(1, false);
    assert.strictEqual(engine.getControlGroupCounts()[1], 2);

    engine.ants.forEach((a) => (a.selected = false));
    assert.strictEqual(engine.selectControlGroup(1, false), 2);
    assert.strictEqual(soldier.selected, true);
    assert.strictEqual(spitter.selected, true);

    // Alt+2 steals Soldier from group 1 into group 2
    engine.ants.forEach((a) => (a.selected = a.id === soldier.id));
    engine.assignControlGroup(2, false, true);
    assert.strictEqual(engine.getControlGroupCounts()[1], 1);
    assert.strictEqual(engine.getControlGroupCounts()[2], 1);

    // 2. Attack-Move cursor via KeyQ & Attack-Move execution
    assert.strictEqual(engine.handleHotKey('KeyQ'), true);
    assert.strictEqual(engine.commandCursor, 'attack_move');
    engine.issueAttackMoveOrder(cx + 200, cy, false);
    assert.strictEqual(soldier.commandMode, 'attack_move');
    assert.strictEqual(engine.commandCursor, null);

    // 3. Hold Position via KeyH: unit holds ground and refuses to chase an out-of-range enemy
    assert.strictEqual(engine.handleHotKey('KeyH'), true);
    assert.strictEqual(soldier.commandMode, 'hold');
    const farEnemy = {
      id: 'far_enemy',
      type: 'termite' as const,
      name: 'Termite',
      x: soldier.x + 120, // inside vision, outside melee range!
      y: soldier.y,
      vx: 0,
      vy: 0,
      radius: 10,
      angle: 0,
      speed: 0,
      maxHp: 100,
      hp: 100,
      damage: 5,
      range: 20,
      visionRange: 200,
      attackCooldown: 1,
      lastAttackTime: 0,
      targetPos: null,
      targetAntId: null,
      targetBuildingId: null,
      spottedTargetType: null,
      telegraphTimer: 0,
      isTelegraphing: false,
      hitFlashTimer: 0,
      bountyFood: 10,
      armor: 0,
    };
    engine.enemies = [farEnemy as any];
    const startX = soldier.x;
    for (let s = 0; s < 10; s++) {
      (engine as any).updateAnts(0.05);
    }
    assert.ok(Math.abs(soldier.x - startX) < 1, 'Hold Position unit must NOT chase out-of-range enemies');

    // 4. Patrol via KeyP: sets patrolOrigin & patrolTarget
    assert.strictEqual(engine.handleHotKey('KeyP'), true);
    assert.strictEqual(engine.commandCursor, 'patrol');
    engine.issuePatrolOrder(cx + 120, cy, false);
    assert.strictEqual(soldier.commandMode, 'patrol');
    assert.ok(soldier.patrolOrigin && soldier.patrolTarget);

    // 5. Tab cycles subgroup cleanly
    engine.ants.forEach((a) => (a.selected = a.id === soldier.id || a.id === spitter.id));
    assert.strictEqual(engine.cycleSelectionSubgroup(), true);
    assert.strictEqual(engine.ants.filter((a) => a.selected).length, 1);
  });

  it('Single-tap Space, Backquote (²), and F1 immediately select the Queen', () => {
    const engine = createTestEngine();
    const queen = engine.ants.find((a) => a.caste === 'queen')!;
    assert.ok(queen);

    for (const code of ['Space', 'Backquote', 'F1']) {
      engine.ants.forEach((a) => (a.selected = false));
      assert.strictEqual(engine.handleHotKey(code), true, `${code} should be handled`);
      assert.strictEqual(queen.selected, true, `${code} should immediately select the Queen`);
    }
  });

  it('Control Groups support Shift+1..9/0 (strictly 10 slots max), append/replace/steal/clear, and building slots', () => {
    const engine = createTestEngine();
    const cx = engine.worldWidth / 2;
    const cy = engine.worldHeight / 2;

    assert.strictEqual(CONTROL_GROUP_SLOTS.length, 10);
    assert.strictEqual(MAX_CONTROL_GROUPS, 10);
    assert.deepStrictEqual([...CONTROL_GROUP_SLOTS], [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
    assert.strictEqual(isValidControlGroupSlot(0), true);
    assert.strictEqual(isValidControlGroupSlot(9), true);
    assert.strictEqual(isValidControlGroupSlot(10), false);
    assert.strictEqual(isValidControlGroupSlot(-1), false);

    const s1 = engine.createAnt('soldier', cx, cy);
    const s2 = engine.createAnt('soldier', cx + 15, cy);
    const sp1 = engine.createAnt('spitter', cx + 30, cy);
    engine.ants.push(s1, s2, sp1);

    // Out-of-range slots (> 9 or < 0) are strictly ignored
    engine.ants.forEach((a) => (a.selected = a.id === s1.id));
    assert.strictEqual(engine.assignControlGroup(10, false), 0);
    assert.strictEqual(engine.assignControlGroup(-1, false), 0);

    // Shift+1 creates group 1 with s1; Shift+1 with s2 appends s2 into group 1
    assert.strictEqual(engine.handleHotKey('Digit1', { shiftKey: true }), true);
    assert.strictEqual(engine.getControlGroupCounts()[1], 1);

    engine.ants.forEach((a) => (a.selected = a.id === s2.id));
    assert.strictEqual(engine.handleHotKey('Digit1', { shiftKey: true }), true);
    assert.strictEqual(engine.getControlGroupCounts()[1], 2);

    // Shift+0 binds slot 0 (10th slot) with sp1
    engine.ants.forEach((a) => (a.selected = a.id === sp1.id));
    assert.strictEqual(engine.handleHotKey('Digit0', { shiftKey: true }), true);
    assert.strictEqual(engine.getControlGroupCounts()[0], 1);
    assert.strictEqual(engine.isControlGroupSelected(0), true);

    // Recall group 1 via Digit1 -> selects s1 + s2
    assert.strictEqual(engine.handleHotKey('Digit1'), true);
    assert.strictEqual(s1.selected, true);
    assert.strictEqual(s2.selected, true);
    assert.strictEqual(sp1.selected, false);
    assert.strictEqual(engine.isControlGroupSelected(1), true);
    assert.strictEqual(engine.isControlGroupSelected(0), false);

    // Recall group 0 via Digit0 -> selects sp1
    assert.strictEqual(engine.handleHotKey('Digit0'), true);
    assert.strictEqual(sp1.selected, true);
    assert.strictEqual(s1.selected, false);

    // Shift+6..9 work cleanly across all 10 slots
    engine.ants.forEach((a) => (a.selected = a.id === s1.id));
    assert.strictEqual(engine.handleHotKey('Digit6', { shiftKey: true }), true);
    assert.strictEqual(engine.handleHotKey('Digit9', { shiftKey: true }), true);
    assert.strictEqual(engine.getControlGroupCounts()[6], 1);
    assert.strictEqual(engine.getControlGroupCounts()[9], 1);

    // Clear group 6
    assert.strictEqual(engine.clearControlGroup(6), true);
    assert.strictEqual(engine.getControlGroupCounts()[6], undefined);

    // Building binding via Shift+5 and recall via Digit5
    const tile = engine.getTile(15, 15);
    if (tile) {
      tile.blocked = false;
      tile.hasMucus = true;
    }
    engine.colonyResources.food = 1000;
    assert.strictEqual(engine.constructBuilding('soldier_chamber', 15, 15), true);
    const barracks = engine.buildings.find((b) => b.type === 'soldier_chamber')!;
    engine.ants.forEach((a) => (a.selected = false));
    engine.selectedBuilding = barracks;
    assert.strictEqual(engine.handleHotKey('Digit5', { shiftKey: true }), true);
    assert.strictEqual(engine.getControlGroupCounts()[5], 1);

    // Deselect building, then recall with Digit5
    engine.selectedBuilding = null;
    assert.strictEqual(engine.handleHotKey('Digit5'), true);
    const recalledBuilding = engine.selectedBuilding as { id: string } | null;
    assert.strictEqual(recalledBuilding?.id, barracks.id);
    assert.strictEqual(engine.isControlGroupSelected(5), true);
  });
});
