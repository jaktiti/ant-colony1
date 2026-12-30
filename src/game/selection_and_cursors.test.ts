import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURSOR_SPECS,
  GameCursorKind,
  getGameCursorCss,
  resolveCanvasCursorKind,
} from './cursors';
import {
  getAntVisualHeight,
  getUnitsInScreenBox,
  pickUnitAtScreen,
  pointToRectDistance,
  pointToSegmentDistance,
  WorldToScreenProjector,
} from './selection';
import { AntEntity } from './types';
import { AntColonyEngine } from './engine';
import {
  BUILDING_REGEN_UPGRADE_CONFIG,
  DEFENSE_GUARD_MAX_UPGRADE_LEVEL,
  DEFENSE_GUARD_UPGRADE_CONFIG,
  DEFENSE_NEST_BASE_GUARDS,
  QUEEN_MAX_ENERGY,
  QUEEN_MUCUS_SPEED_MULTIPLIER,
  STARTING_FOOD,
  TURRET_UPGRADE_CONFIGS,
  calculateAntDamage,
  calculateAntSpeed,
  calculateBuildingRegenPerSec,
  calculateDefenseNestMaxGuards,
  calculateIncomingDamage,
  calculateWallBreakDps,
  canCasteBreakWall,
  createDefaultUpgrades,
  isWithinWallBreakReach,
} from './rules';

function makeAnt(overrides: Partial<AntEntity> & { id: string }): AntEntity {
  return {
    id: overrides.id,
    caste: overrides.caste ?? 'soldier',
    team: overrides.team ?? 'red',
    x: overrides.x ?? 0,
    y: overrides.y ?? 0,
    vx: 0,
    vy: 0,
    radius: overrides.radius ?? 13,
    angle: 0,
    speed: 60,
    maxHp: overrides.maxHp ?? 100,
    hp: overrides.hp ?? 100,
    damage: 10,
    range: 20,
    attackCooldown: 1,
    lastAttackTime: 0,
    state: 'idle',
    targetPos: null,
    targetEntityId: null,
    targetTileKey: null,
    carryingType: null,
    carryingAmount: 0,
    selected: overrides.selected ?? false,
    legPhase: 0,
    hitFlashTimer: 0,
    commandMode: 'auto',
  };
}

// Simulated angled 3D perspective projector: heightY shifts screen Y upward by 1.35 * heightY
const angledProjector: WorldToScreenProjector = (wx, wy, heightY) => ({
  x: 500 + wx,
  y: 400 + wy * 0.72 - heightY * 1.35,
  visible: true,
});

test('getGameCursorCss builds valid sleek 24x24 SVG data-URI strings with exact hotspots for every cursor kind', () => {
  const kinds: GameCursorKind[] = [
    'default',
    'pointer',
    'attack',
    'move',
    'patrol',
    'break_wall',
    'build',
    'grabbing',
    'not-allowed',
  ];

  for (const kind of kinds) {
    const css = getGameCursorCss(kind);
    const spec = CURSOR_SPECS[kind];
    assert.ok(css.startsWith('url("data:image/svg+xml,'), `Expected SVG data URI for ${kind}`);
    assert.ok(spec.svg.includes('width="24" height="24"'), `Expected finer 24x24 SVG cursor for ${kind}`);
    assert.ok(
      css.endsWith(`") ${spec.hotX} ${spec.hotY}, ${spec.fallback}`),
      `Expected hotspot ${spec.hotX} ${spec.hotY} and fallback ${spec.fallback} for ${kind}, got ${css}`
    );
  }

  assert.equal(CURSOR_SPECS.default.hotX, 2);
  assert.equal(CURSOR_SPECS.default.hotY, 2);
  assert.equal(CURSOR_SPECS.pointer.hotX, 2);
  assert.equal(CURSOR_SPECS.pointer.hotY, 2);
  assert.equal(CURSOR_SPECS.attack.hotX, 12);
  assert.equal(CURSOR_SPECS.attack.hotY, 12);
  assert.equal(CURSOR_SPECS.break_wall.hotX, 12);
  assert.equal(CURSOR_SPECS.break_wall.hotY, 12);
  assert.equal(CURSOR_SPECS.build.hotX, 12);
  assert.equal(CURSOR_SPECS.build.hotY, 12);
});

test('resolveCanvasCursorKind enforces strict RTS contextual cursor priority', () => {
  assert.equal(
    resolveCanvasCursorKind({
      isPanning: true,
      hasBuildMode: true,
      commandCursor: 'attack_move',
      hoveringEnemyWithSelection: true,
      hoveringSelectable: true,
    }),
    'grabbing'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: true,
      commandCursor: 'attack_move',
      hoveringEnemyWithSelection: true,
      hoveringSelectable: true,
    }),
    'build'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: 'attack_move',
      hoveringEnemyWithSelection: false,
      hoveringSelectable: true,
    }),
    'attack'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: 'patrol',
      hoveringEnemyWithSelection: false,
      hoveringSelectable: true,
    }),
    'patrol'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: 'move',
      hoveringEnemyWithSelection: false,
      hoveringSelectable: false,
    }),
    'move'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: null,
      hoveringEnemyWithSelection: true,
      hoveringSelectable: true,
    }),
    'attack'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: null,
      hoveringEnemyWithSelection: false,
      hoveringSelectable: true,
    }),
    'pointer'
  );

  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: null,
      hoveringEnemyWithSelection: false,
      hoveringSelectable: false,
    }),
    'default'
  );
});

test('pickUnitAtScreen hits elevated 3D visual body despite vertical perspective parallax', () => {
  const queen = makeAnt({ id: 'queen', caste: 'queen', x: 0, y: 0, radius: 22 });
  const bodyPt = angledProjector(queen.x, queen.y, getAntVisualHeight('queen'));
  const basePt = angledProjector(queen.x, queen.y, 0);

  // Confirm significant vertical separation in 3D perspective
  assert.ok(basePt.y - bodyPt.y >= 25);

  // Clicking slightly above the 3D body center (far above Y=0 ground ring) still picks the Queen
  const hit = pickUnitAtScreen(
    [queen],
    bodyPt.x,
    bodyPt.y - 10,
    1,
    angledProjector,
    (a) => a.team === 'red'
  );
  assert.equal(hit?.id, 'queen');
});

test('pickUnitAtScreen ignores dead and rival-team ants and lets direct clicks pick a worker beside the Queen', () => {
  const queen = makeAnt({ id: 'queen', caste: 'queen', x: 0, y: 0, radius: 22 });
  const worker = makeAnt({ id: 'worker_1', caste: 'worker', x: 28, y: 0, radius: 10 });
  const deadSoldier = makeAnt({ id: 'dead_1', caste: 'soldier', x: 28, y: 0, hp: 0 });
  const enemy = makeAnt({ id: 'enemy_1', caste: 'soldier', x: 28, y: 0, team: 'blue' });

  const workerBody = angledProjector(worker.x, worker.y, getAntVisualHeight('worker'));

  const picked = pickUnitAtScreen(
    [queen, deadSoldier, enemy, worker],
    workerBody.x + 2,
    workerBody.y,
    1,
    angledProjector,
    (a) => a.team === 'red'
  );
  assert.equal(picked?.id, 'worker_1');
});

test('getUnitsInScreenBox uses circle-vs-rect intersection, handles reversed drags, and excludes dead/enemy ants', () => {
  const s1 = makeAnt({ id: 's1', caste: 'soldier', x: 0, y: 0, radius: 13 });
  const s2Edge = makeAnt({ id: 's2_edge', caste: 'soldier', x: 58, y: 0, radius: 13 });
  const sFar = makeAnt({ id: 's_far', caste: 'soldier', x: 200, y: 0, radius: 13 });
  const enemy = makeAnt({ id: 'enemy', caste: 'soldier', x: 10, y: 0, team: 'blue' });
  const dead = makeAnt({ id: 'dead', caste: 'soldier', x: 10, y: 0, hp: 0 });

  const p1 = angledProjector(s1.x, s1.y, 0);
  // Box spans [p1.x - 10 .. p1.x + 50, p1.y - 30 .. p1.y + 20] dragged bottom-right to top-left
  // s2Edge center is at p1.x + 58 (8px outside box edge, within its ~12px visual radius)
  const hits = getUnitsInScreenBox(
    [s1, s2Edge, sFar, enemy, dead],
    p1.x + 50,
    p1.y + 20,
    p1.x - 10,
    p1.y - 30,
    1,
    angledProjector,
    (a) => a.team === 'red'
  );

  const ids = hits.map((a) => a.id).sort();
  assert.deepEqual(ids, ['s1', 's2_edge']);

  // Empty box returns []
  const emptyHits = getUnitsInScreenBox(
    [s1, s2Edge],
    900,
    900,
    980,
    980,
    1,
    angledProjector,
    (a) => a.team === 'red'
  );
  assert.deepEqual(emptyHits, []);
});

function createMockCanvasForEngine(): HTMLCanvasElement {
  const ctx = {
    save: () => {},
    restore: () => {},
    fillRect: () => {},
    clearRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    arc: () => {},
    ellipse: () => {},
    moveTo: () => {},
    lineTo: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {},
    measureText: () => ({ width: 40 }),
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

test('geometry helpers return exact distances', () => {
  assert.equal(pointToSegmentDistance(10, 5, 0, 0, 20, 0), 5);
  assert.equal(pointToSegmentDistance(5, 5, 5, 5, 5, 5), 0);
  assert.equal(pointToRectDistance(15, 15, 10, 10, 20, 20), 0);
  assert.equal(pointToRectDistance(23, 24, 10, 10, 20, 20), 5);
});

test('selectAllArmy selects soldiers, spitters, and titans while strictly excluding Queen, workers, and Defense Nest temp_guard', () => {
  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );

  const queen = engine.ants.find((a) => a.caste === 'queen')!;
  const worker = engine.createAnt('worker', 400, 400);
  const soldier = engine.createAnt('soldier', 420, 400);
  const spitter = engine.createAnt('spitter', 440, 400);
  const titan = engine.createAnt('titan', 460, 400);
  const guard = engine.createAnt('temp_guard', 480, 400, { isTemporary: true, tempLifetime: 30 });
  engine.ants.push(worker, soldier, spitter, titan, guard);

  queen.selected = true;
  guard.selected = true;

  const count = engine.selectAllArmy();
  assert.equal(count, 3);
  assert.equal(soldier.selected, true);
  assert.equal(spitter.selected, true);
  assert.equal(titan.selected, true);
  assert.equal(queen.selected, false, 'Queen must NOT be selected by Select Army');
  assert.equal(worker.selected, false, 'Workers must NOT be selected by Select Army');
  assert.equal(guard.selected, false, 'Defense Nest temp_guard must NOT be selected by Select Army');
});

test('Defense Nest temp_guard units inherit colony melee damage and global armor upgrades capped at level 2 max', () => {
  assert.equal(DEFENSE_GUARD_MAX_UPGRADE_LEVEL, 2);
  const baseUp = createDefaultUpgrades();
  const lvl2 = { ...baseUp, meleeDamageLevel: 2, globalArmorLevel: 2 };
  const lvl4 = { ...baseUp, meleeDamageLevel: 4, globalArmorLevel: 4 };

  const baseDmg = calculateAntDamage('temp_guard', baseUp);
  assert.equal(calculateAntDamage('temp_guard', lvl2), baseDmg + 2 * 4);
  // Strictly capped at level 2 even when colony reaches level 4!
  assert.equal(calculateAntDamage('temp_guard', lvl4), baseDmg + 2 * 4);
  // Meanwhile soldiers still benefit fully from level 4
  assert.equal(calculateAntDamage('soldier', lvl4), calculateAntDamage('soldier', baseUp) + 4 * 6);

  const lvl2Mitigated = Math.round(100 * Math.pow(0.88, 2));
  const lvl4Mitigated = Math.round(100 * Math.pow(0.88, 4));
  assert.equal(calculateIncomingDamage(100, 'temp_guard', lvl2), lvl2Mitigated);
  assert.equal(calculateIncomingDamage(100, 'temp_guard', lvl4), lvl2Mitigated);
  assert.equal(calculateIncomingDamage(100, 'soldier', lvl4), lvl4Mitigated);

  // Verify live engine spawns and retroactively upgrades temp_guard damage (capped at lvl 2)
  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );
  const guard = engine.createAnt('temp_guard', 400, 400, { isTemporary: true });
  engine.ants.push(guard);
  assert.equal(guard.damage, baseDmg);

  engine.colonyResources.food = 1000;
  for (let lvl = 1; lvl <= 3; lvl++) {
    assert.equal(engine.queueQueenUpgrade('meleeDamageLevel'), true);
    engine.queenResearchQueue[0].remaining = 0.01;
    (engine as unknown as { updateQueenResearch: (dt: number) => void }).updateQueenResearch(0.05);
  }
  assert.equal(engine.upgrades.meleeDamageLevel, 3);
  assert.equal(guard.damage, baseDmg + 2 * 4, 'temp_guard damage must remain capped at level 2');
});

test('Defense Nest spawns 2 base guards, upgrades personally over 3 timed levels to 5 guards, and regenerates dead guards', () => {
  assert.equal(DEFENSE_NEST_BASE_GUARDS, 2);
  assert.equal(DEFENSE_GUARD_UPGRADE_CONFIG.maxLevel, 3);
  assert.equal(calculateDefenseNestMaxGuards({ defenseGuardLevel: 0 }), 2);
  assert.equal(calculateDefenseNestMaxGuards({ defenseGuardLevel: 1 }), 3);
  assert.equal(calculateDefenseNestMaxGuards({ defenseGuardLevel: 2 }), 4);
  assert.equal(calculateDefenseNestMaxGuards({ defenseGuardLevel: 3 }), 5);

  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );
  engine.colonyResources.food = 2000;

  const clearedTiles = engine.mapTiles.filter((t) => !t.blocked);
  clearedTiles[0].hasMucus = true;
  clearedTiles[1].hasMucus = true;
  assert.equal(engine.constructBuilding('defense_nest', clearedTiles[0].col, clearedTiles[0].row), true);
  assert.equal(engine.constructBuilding('defense_nest', clearedTiles[1].col, clearedTiles[1].row), true);

  const [nest1, nest2] = engine.buildings.filter((b) => b.type === 'defense_nest');
  const updateBld = (dt: number) =>
    (engine as unknown as { updateBuildings: (d: number) => void }).updateBuildings(dt);

  // Base nest spawns strictly 2 guards max (not 3)
  for (let i = 0; i < 4; i++) updateBld(8.0);
  assert.equal(nest1.spawnedUnitIds.length, 2);
  assert.equal(nest2.spawnedUnitIds.length, 2);

  // Research all 3 personal levels on nest1 ONLY (50s -> 70s -> 90s), cannot stack while active
  for (let expectedLvl = 1; expectedLvl <= 3; expectedLvl++) {
    assert.equal(engine.queueDefenseNestGuardUpgrade(nest1.id), true);
    assert.equal(nest1.researchQueue?.[0].duration, 50 + (expectedLvl - 1) * 20);
    assert.equal(engine.queueDefenseNestGuardUpgrade(nest1.id), false, 'Cannot stack same upgrade');
    nest1.researchQueue![0].remaining = 0.01;
    updateBld(0.05);
    assert.equal(nest1.defenseGuardLevel, expectedLvl);
    assert.equal(nest2.defenseGuardLevel || 0, 0, 'Upgrade must be strictly personal to nest1');
  }
  assert.equal(engine.queueDefenseNestGuardUpgrade(nest1.id), false, 'Caps strictly at level 3');

  // Spawn up to 5 guards on nest1 while nest2 stays at 2
  for (let i = 0; i < 5; i++) updateBld(8.0);
  assert.equal(nest1.spawnedUnitIds.length, 5);
  assert.equal(nest2.spawnedUnitIds.length, 2);

  // Kill all 5 guards of nest1 and verify nest1 regenerates all 5 back!
  engine.ants = engine.ants.filter((a) => a.assignedBuildingId !== nest1.id);
  for (let i = 0; i < 6; i++) updateBld(8.0);
  assert.equal(nest1.spawnedUnitIds.length, 5);
  const aliveNest1Guards = engine.ants.filter((a) => a.assignedBuildingId === nest1.id && a.hp > 0);
  assert.equal(aliveNest1Guards.length, 5);
});

test('Personal Building Regeneration upgrade (2 levels max) applies strictly per building on all building types', () => {
  assert.equal(BUILDING_REGEN_UPGRADE_CONFIG.maxLevel, 2);
  const turretRegenCfg = TURRET_UPGRADE_CONFIGS.find((c) => c.id === 'turretRegenLevel');
  assert.equal(turretRegenCfg?.maxLevel, 2);
  assert.equal(calculateBuildingRegenPerSec({ buildingRegenLevel: 0 }), 0);
  assert.equal(calculateBuildingRegenPerSec({ buildingRegenLevel: 1 }), 4);
  assert.equal(calculateBuildingRegenPerSec({ buildingRegenLevel: 2 }), 8);

  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );
  engine.colonyResources.food = 1000;

  const clearedTiles = engine.mapTiles.filter((t) => !t.blocked);
  assert.ok(clearedTiles.length >= 2);
  clearedTiles[0].hasMucus = true;
  clearedTiles[1].hasMucus = true;
  assert.equal(engine.constructBuilding('harvester', clearedTiles[0].col, clearedTiles[0].row), true);
  assert.equal(engine.constructBuilding('harvester', clearedTiles[1].col, clearedTiles[1].row), true);

  const [b1, b2] = engine.buildings.filter((b) => b.type === 'harvester');
  assert.ok(b1 && b2);

  // Queue level 1 on b1 ONLY
  const foodBefore = engine.colonyResources.food;
  assert.equal(engine.queueBuildingRegenUpgrade(b1.id), true);
  assert.equal(b1.researchQueue?.length, 1);
  assert.equal(b2.researchQueue?.length, 0);

  // Cannot double-stack same upgrade while in queue
  assert.equal(engine.queueBuildingRegenUpgrade(b1.id), false);

  // Cancel refunds 100% food
  assert.equal(engine.cancelBuildingResearch(b1.id, 0), true);
  assert.equal(engine.colonyResources.food, foodBefore);

  // Complete level 1 and level 2 on b1, verify cap at 2 and zero bleed to b2
  assert.equal(engine.queueBuildingRegenUpgrade(b1.id), true);
  b1.researchQueue![0].remaining = 0.01;
  (engine as unknown as { updateBuildings: (dt: number) => void }).updateBuildings(0.05);
  assert.equal(b1.buildingRegenLevel, 1);
  assert.equal(b2.buildingRegenLevel || 0, 0);

  assert.equal(engine.queueBuildingRegenUpgrade(b1.id), true);
  b1.researchQueue![0].remaining = 0.01;
  (engine as unknown as { updateBuildings: (dt: number) => void }).updateBuildings(0.05);
  assert.equal(b1.buildingRegenLevel, 2);
  assert.equal(engine.queueBuildingRegenUpgrade(b1.id), false, 'Building regen must cap at level 2');

  // Verify personal HP healing on b1 ONLY (not b2)
  b1.hp = 100;
  b2.hp = 100;
  (engine as unknown as { updateBuildings: (dt: number) => void }).updateBuildings(1.05);
  assert.equal(b1.hp, 108);
  assert.equal(b2.hp, 100);
});

test('Game starts with 300 food, Queen has max 150 energy, and Queen moves faster on mucus', () => {
  assert.equal(STARTING_FOOD, 300);
  assert.equal(QUEEN_MAX_ENERGY, 150);
  assert.ok(QUEEN_MUCUS_SPEED_MULTIPLIER > 1.2);

  const upg = createDefaultUpgrades();
  const queenNormalSpeed = calculateAntSpeed('queen', upg, false);
  const queenMucusSpeed = calculateAntSpeed('queen', upg, true);
  assert.ok(queenMucusSpeed > queenNormalSpeed, `Expected Queen mucus speed (${queenMucusSpeed}) > normal (${queenNormalSpeed})`);

  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );

  assert.equal(engine.colonyResources.food, 300);
  const queen = engine.ants.find((a) => a.caste === 'queen')!;
  assert.ok(queen);
  assert.equal(queen.maxEnergy, 150);
  assert.equal(queen.energy, 150);

  // Energy regen must cap strictly at 150
  queen.energy = 149.9;
  (engine as unknown as { updateSimulation: (dt: number) => void }).updateSimulation(1.0);
  assert.ok((queen.energy || 0) <= 150, `Queen energy must cap at 150, got ${queen.energy}`);

  // Verify live Queen speed increases when standing on a mucus tile vs plain ground
  const tile = engine.getTileAtWorld(queen.x, queen.y)!;
  tile.hasMucus = false;
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.016);
  assert.equal(queen.speed, queenNormalSpeed);

  tile.hasMucus = true;
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.016);
  assert.equal(queen.speed, queenMucusSpeed);
});

test('Wall breaking requires explicit Break Wall mode, works diagonally on contact, and scales Soldier/Queen damage with upgrades', () => {
  assert.equal(canCasteBreakWall('queen'), true);
  assert.equal(canCasteBreakWall('soldier'), true);
  assert.equal(canCasteBreakWall('worker'), true);
  assert.equal(canCasteBreakWall('spitter'), false);
  assert.equal(canCasteBreakWall('temp_guard'), false);

  // Diagonal corner touch check: wall tile at (120, 120)..(180, 180)
  // Soldier (radius 13) standing diagonally touching top-left corner (120,120) at (110, 110) -> dist = ~14.1 <= 13+16=29
  assert.equal(isWithinWallBreakReach(110, 110, 13, 120, 120, 60), true);
  // Queen (radius 26) standing diagonally touching top-left corner (120,120) at (98, 98) -> dist = ~31.1 <= 26+16=42
  assert.equal(isWithinWallBreakReach(98, 98, 26, 120, 120, 60), true);
  // Far unit is NOT within reach
  assert.equal(isWithinWallBreakReach(40, 40, 13, 120, 120, 60), false);

  // Verify wall break DPS scales with meleeDamageLevel for both Soldier and Queen
  const upg0 = createDefaultUpgrades();
  const upg3 = { ...createDefaultUpgrades(), meleeDamageLevel: 3 };
  assert.equal(calculateWallBreakDps('soldier', upg0), 18);
  assert.equal(calculateWallBreakDps('soldier', upg3), 36);
  assert.equal(calculateWallBreakDps('queen', upg0), 35);
  assert.equal(calculateWallBreakDps('queen', upg3), 80);

  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );

  // Pick a breakable wall tile adjacent to cleared space
  const wallTile = engine.mapTiles.find((t) => t.blocked && t.maxHp > 0 && t.maxHp < 9999)!;
  assert.ok(wallTile);
  wallTile.hp = 90;
  wallTile.maxHp = 90;

  const queen = engine.ants.find((a) => a.caste === 'queen')!;
  // Position Queen diagonally touching the wall's top-left corner
  queen.x = wallTile.x - 18;
  queen.y = wallTile.y - 18;
  queen.selected = true;
  queen.energy = 150;

  // 1. Direct right-click on wall MUST NOT break wall or set targetTileKey
  engine.handleRightClick(wallTile.x + 30, wallTile.y + 30);
  assert.equal(wallTile.blocked, true, 'Direct right-click must NOT break walls');
  assert.equal(queen.targetTileKey, null, 'Direct right-click must NOT issue dig order');
  assert.equal(queen.energy, 150, 'Direct right-click must NOT spend Queen energy');

  // 2. Enter Break Wall mode with Queen mining mode OFF -> Queen damages wall via upgraded damage (0 energy!)
  engine.queenMiningMode = false;
  engine.upgrades.meleeDamageLevel = 2; // Queen damage = 35 + 30 = 65 DPS
  engine.setCommandCursor('break_wall');
  assert.equal(engine.commandCursor, 'break_wall');
  assert.equal(
    resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: false,
      commandCursor: engine.commandCursor,
      hoveringEnemyWithSelection: false,
      hoveringSelectable: false,
    }),
    'break_wall'
  );

  engine.issueOrderAtWorld(wallTile.x + 30, wallTile.y + 30, false);
  assert.equal(engine.commandCursor, null, 'Break Wall mode resets after clicking a valid wall');
  assert.equal(queen.targetTileKey, `${wallTile.col},${wallTile.row}`);

  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(1.0);
  assert.equal(queen.energy, 150, 'Queen with Mining Mode OFF must NOT spend energy');
  assert.equal(wallTile.hp, 90 - 65, 'Queen without Mining Mode deals upgraded damage (65 DPS) even diagonally');

  // 3. Soldier diagonally touching wall breaks it with upgraded Soldier damage!
  const soldier = makeAnt({
    id: 'sol_breaker',
    caste: 'soldier',
    team: engine.playerTeam,
    x: wallTile.x - 10,
    y: wallTile.y - 10,
    radius: 13,
    selected: true,
  });
  queen.selected = false;
  queen.targetTileKey = null;
  engine.ants.push(soldier);

  wallTile.hp = 60;
  engine.setCommandCursor('break_wall');
  engine.issueOrderAtWorld(wallTile.x + 30, wallTile.y + 30, false);
  assert.equal(soldier.targetTileKey, `${wallTile.col},${wallTile.row}`);
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(1.0);
  // Soldier at meleeDamageLevel 2 = 18 + 12 = 30 DPS
  assert.equal(wallTile.hp, 30, 'Soldier deals upgraded damage (30 DPS) diagonally on contact');
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(1.05);
  assert.equal(wallTile.blocked, false, 'Soldier finishes breaking wall cleanly');
});

test('Wall-break attack animation never triggers early while walking toward a distant block; it triggers only right in front of the block', () => {
  const engine = new AntColonyEngine(
    createMockCanvasForEngine(),
    { onStateUpdate: () => {}, onGameOver: () => {}, onVictory: () => {} },
    { mapSize: 'small', mapLayout: 'random' }
  );

  const queen = engine.ants.find((a) => a.caste === 'queen')!;
  engine.ants.forEach((a) => (a.selected = a.id === queen.id));

  // Find a breakable wall tile at least 180px away from the Queen
  const farWall = engine.mapTiles.find(
    (t) =>
      t.blocked &&
      t.maxHp > 0 &&
      t.maxHp < 9999 &&
      Math.hypot(t.x + 30 - queen.x, t.y + 30 - queen.y) > 180
  )!;
  assert.ok(farWall, 'Should find a breakable wall tile far from the Queen');

  // Case 1: Mining Mode OFF (continuous breaking)
  engine.queenMiningMode = false;
  queen.lastAttackTime = 0;
  engine.issueBreakWallOrder(farWall.x + 30, farWall.y + 30, false);
  assert.equal(queen.targetTileKey, `${farWall.col},${farWall.row}`);
  assert.equal(queen.state, 'moving', 'Queen must stay in moving state immediately after ordering a distant wall break');
  assert.equal(queen.lastAttackTime, 0, 'Queen must NOT trigger attack strike while far from the wall');

  // Tick a few walking steps while still far from the wall
  for (let i = 0; i < 10; i++) {
    (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
  }
  assert.equal(
    isWithinWallBreakReach(queen.x, queen.y, queen.radius, farWall.x, farWall.y, 60),
    false,
    'Queen should still be far from the target wall after 0.5s'
  );
  assert.equal(queen.state, 'moving', 'Queen must remain in moving state (no digging/attack animation) while walking toward the block');

  // Even at 32px in front of the block face, Queen must STILL be walking closer (no premature slashing!)
  queen.x = farWall.x - 32;
  queen.y = farWall.y + 30;
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
  assert.equal(queen.state, 'moving', 'Queen must still be moving at 32px before the block face');

  // Move Queen right in front of the block face (22px) -> now she switches to 'digging'
  queen.x = farWall.x - 22;
  queen.y = farWall.y + 30;
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
  assert.equal(queen.state, 'digging', 'Queen must switch to digging state once right in front of the block');

  // Case 2: Mining Mode ON (instant smash with 20 energy) on another far wall
  const farWall2 = engine.mapTiles.find(
    (t) =>
      t.blocked &&
      t.maxHp > 0 &&
      t.maxHp < 9999 &&
      t !== farWall &&
      Math.hypot(t.x + 30 - queen.x, t.y + 30 - queen.y) > 180
  )!;
  assert.ok(farWall2, 'Should find a second distant breakable wall');
  engine.queenMiningMode = true;
  queen.energy = 100;
  queen.lastAttackTime = 0;
  engine.issueBreakWallOrder(farWall2.x + 30, farWall2.y + 30, false);
  assert.equal(queen.state, 'moving', 'Mining-mode Queen must stay moving while walking to a distant wall');
  assert.equal(queen.lastAttackTime, 0, 'Mining-mode Queen must NOT slash early while far from the wall');
  assert.equal(farWall2.blocked, true, 'Distant wall must remain intact until Queen reaches it');

  // Place Queen right in front of farWall2 (22px) -> strike triggers & block breaks right at the face
  queen.x = farWall2.x - 22;
  queen.y = farWall2.y + 30;
  (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(0.05);
  assert.equal(farWall2.blocked, false, 'Wall breaks once Queen arrives right in front of it');
  assert.ok(queen.lastAttackTime > 0, 'Queen melee strike animation triggers right in front of the block');
});



