import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HighCraftRenderer,
  RenderContextState,
  SubterraneanTileAtlas,
  tileHash,
} from './renderer';
import {
  AntEntity,
  BuildingEntity,
  BuildingType,
  EnemyEntity,
  EnemyType,
  MapTile,
  Particle,
  Projectile,
  ResourceNode,
} from './types';

function createMockCanvasContext() {
  const calls: string[] = [];
  const gradientStub = {
    addColorStop: () => {},
  };

  const ctx: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'transparent',
    shadowBlur: 0,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    translate: () => calls.push('translate'),
    rotate: () => calls.push('rotate'),
    scale: () => calls.push('scale'),
    beginPath: () => calls.push('beginPath'),
    closePath: () => calls.push('closePath'),
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    bezierCurveTo: () => {},
    arc: () => {},
    ellipse: () => {},
    rect: () => {},
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    fillRect: () => calls.push('fillRect'),
    strokeRect: () => calls.push('strokeRect'),
    fillText: () => calls.push('fillText'),
    strokeText: () => calls.push('strokeText'),
    setLineDash: () => {},
    drawImage: () => calls.push('drawImage'),
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    calls,
  };
}

function makeRenderState(overrides?: Partial<RenderContextState>): RenderContextState {
  return {
    time: 12.5,
    cameraX: 0,
    cameraY: 0,
    cameraZoom: 1,
    viewWidth: 1440,
    viewHeight: 900,
    worldWidth: 2160,
    worldHeight: 2160,
    queenType: 'standard',
    selectedBuildingId: null,
    ...overrides,
  };
}

test('tileHash is deterministic and stays within [0, 1)', () => {
  const h1 = tileHash(5, 12, 11);
  const h2 = tileHash(5, 12, 11);
  const h3 = tileHash(6, 12, 11);

  assert.equal(h1, h2);
  assert.notEqual(h1, h3);

  for (let c = 0; c < 20; c++) {
    for (let r = 0; r < 20; r++) {
      const v = tileHash(c, r, 37);
      assert.ok(v >= 0 && v < 1, `Hash out of bounds: ${v}`);
    }
  }
});

test('SubterraneanTileAtlas initializes safely in headless Node environment', () => {
  const atlas = new SubterraneanTileAtlas();
  assert.doesNotThrow(() => atlas.ensureInitialized());
  assert.equal(atlas.getFloor(0, 0), null);
  assert.equal(atlas.getMucus(0, 0), null);
  assert.equal(atlas.getDirtWall(0, 0), null);
  assert.equal(atlas.getRockWall(0, 0), null);
});

test('HighCraftRenderer renders terrain, resources, all 7 buildings, all castes, all 7 enemy species, projectiles, particles, lighting, and atmosphere without error', () => {
  const renderer = new HighCraftRenderer();
  const { ctx, calls } = createMockCanvasContext();
  const state = makeRenderState({ selectedBuildingId: 'b-harvester' });

  // 1. Tiles (cleared floor, mucus floor, damaged dirt wall, rock wall)
  const tiles: MapTile[] = [
    { col: 0, row: 0, x: 0, y: 0, type: 'wall_rock', hp: 100, maxHp: 100, blocked: true, hasMucus: false },
    { col: 1, row: 0, x: 60, y: 0, type: 'wall_dirt', hp: 30, maxHp: 100, blocked: true, hasMucus: false },
    { col: 0, row: 1, x: 0, y: 60, type: 'cleared', hp: 0, maxHp: 0, blocked: false, hasMucus: true },
    { col: 1, row: 1, x: 60, y: 60, type: 'cleared', hp: 0, maxHp: 0, blocked: false, hasMucus: false },
  ];
  const tileMap = new Map(tiles.map((t) => [`${t.col},${t.row}`, t]));
  renderer.renderTiles(ctx, tiles, (c, r) => tileMap.get(`${c},${r}`) ?? null, state);

  // 2. Resources (all 3 visual styles)
  const resources: ResourceNode[] = [
    { id: 'r1', x: 120, y: 120, type: 'food', amount: 300, maxAmount: 300, radius: 18, visualStyle: 'sugar' },
    { id: 'r2', x: 200, y: 120, type: 'food', amount: 250, maxAmount: 350, radius: 18, visualStyle: 'aphid' },
    { id: 'r3', x: 280, y: 120, type: 'food', amount: 180, maxAmount: 400, radius: 20, visualStyle: 'seed' },
  ];
  renderer.renderResources(ctx, resources, state);

  // 3. All 9 building types
  const buildingTypes: BuildingType[] = [
    'harvester',
    'defense_nest',
    'soldier_chamber',
    'spitter_den',
    'titan_chamber',
    'turret',
    'mucus_spreader',
    'storage_depot',
    'support_bastion',
  ];
  const buildings: BuildingEntity[] = buildingTypes.map((type, idx) => ({
    id: `b-${type}`,
    type,
    name: type,
    gridX: idx + 1,
    gridY: 2,
    tileWidth: 1,
    tileHeight: 1,
    worldX: 120 + idx * 80,
    worldY: 220,
    hp: 300,
    maxHp: 300,
    radius: 26,
    costFood: 50,
    spawnTimer: 0,
    spawnInterval: 10,
    spawnedUnitIds: [],
    isActive: true,
    mode: type === 'harvester' ? 'passive_siphon' : undefined,
    hasSlowUpgrade: type === 'defense_nest',
    slowRadius: 150,
    isProducingTitan: type === 'titan_chamber',
    titanProductionTimer: type === 'titan_chamber' ? 6 : undefined,
    titanProductionDuration: type === 'titan_chamber' ? 15 : undefined,
    team: 'red',
  }));
  renderer.renderBuildings(ctx, buildings, state);

  // 4. All ant castes including cloaked burrowed worker and Fire Queen/Titan
  const baseAntFields = {
    vx: 0,
    vy: 0,
    attackCooldown: 1,
    lastAttackTime: 0,
    targetPos: null,
    targetEntityId: null,
    targetTileKey: null,
    carryingAmount: 0,
    carryingType: null as 'food' | null,
    hitFlashTimer: 0,
  };

  const ants: AntEntity[] = [
    {
      ...baseAntFields,
      id: 'a-queen',
      caste: 'queen',
      queenType: 'standard',
      team: 'red',
      x: 150,
      y: 350,
      angle: 0.4,
      hp: 900,
      maxHp: 1000,
      energy: 200,
      maxEnergy: 250,
      speed: 80,
      damage: 40,
      range: 45,
      radius: 22,
      state: 'idle',
      selected: true,
      legPhase: 1.2,
    },
    {
      ...baseAntFields,
      id: 'a-fire-queen',
      caste: 'queen',
      queenType: 'fire',
      team: 'blue',
      x: 240,
      y: 350,
      angle: 0.1,
      hp: 1000,
      maxHp: 1000,
      energy: 250,
      maxEnergy: 250,
      speed: 80,
      damage: 40,
      range: 45,
      radius: 22,
      state: 'idle',
      selected: false,
      legPhase: 2.1,
    },
    {
      ...baseAntFields,
      id: 'a-worker-burrowed',
      caste: 'worker',
      team: 'red',
      x: 310,
      y: 350,
      angle: 0,
      hp: 60,
      maxHp: 60,
      speed: 110,
      damage: 6,
      range: 20,
      radius: 9,
      state: 'returning',
      selected: true,
      carryingAmount: 10,
      carryingType: 'food',
      legPhase: 0.5,
      isCloaked: true,
    },
    {
      ...baseAntFields,
      id: 'a-soldier',
      caste: 'soldier',
      team: 'red',
      x: 370,
      y: 350,
      angle: 1.1,
      hp: 120,
      maxHp: 150,
      speed: 100,
      damage: 18,
      range: 26,
      radius: 12,
      state: 'attacking',
      selected: false,
      legPhase: 3.1,
      hasFlag: true,
    },
    {
      ...baseAntFields,
      id: 'a-spitter',
      caste: 'spitter',
      queenType: 'fire',
      team: 'red',
      x: 420,
      y: 350,
      angle: 0,
      hp: 90,
      maxHp: 90,
      speed: 95,
      damage: 22,
      range: 170,
      radius: 11,
      state: 'idle',
      selected: false,
      legPhase: 0.9,
    },
    {
      ...baseAntFields,
      id: 'a-titan',
      caste: 'titan',
      queenType: 'fire',
      team: 'red',
      x: 490,
      y: 350,
      angle: -0.5,
      hp: 500,
      maxHp: 500,
      speed: 75,
      damage: 55,
      range: 180,
      radius: 20,
      state: 'idle',
      selected: false,
      legPhase: 2.0,
    },
  ];
  renderer.renderAnts(ctx, ants, state);

  // 5. All 7 enemy species
  const enemyTypes: EnemyType[] = [
    'termite',
    'spider',
    'centipede',
    'spitter_bug',
    'beetle_boss',
    'mantis_boss',
    'termite_queen',
  ];
  for (const [idx, type] of enemyTypes.entries()) {
    const enemy: EnemyEntity = {
      id: `e-${type}`,
      type,
      name: type,
      x: 120 + idx * 70,
      y: 500,
      vx: 0,
      vy: 0,
      angle: 0.3,
      hp: 200,
      maxHp: 200,
      speed: 65,
      damage: 15,
      range: 40,
      attackCooldown: 1,
      lastAttackTime: 0,
      targetPos: null,
      targetAntId: null,
      radius: type.includes('boss') || type === 'termite_queen' ? 24 : 13,
      hitFlashTimer: 0,
      isTelegraphing: idx % 2 === 0,
      telegraphTimer: 0.3,
      bountyFood: 15,
      armor: 2,
    };
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    renderer.renderEnemyBody(ctx, enemy, state.time);
    ctx.restore();
  }

  // 6. All projectile types & particles
  const projectiles: Projectile[] = [
    { id: 'p1', x: 100, y: 100, vx: 200, vy: 50, speed: 206, damage: 15, isFriendly: true, life: 1, maxLife: 1, type: 'acid' },
    { id: 'p2', x: 140, y: 100, vx: 220, vy: 20, speed: 221, damage: 25, isFriendly: true, life: 1, maxLife: 1, type: 'fire' },
    { id: 'p3', x: 180, y: 100, vx: 180, vy: -30, speed: 182, damage: 60, isFriendly: true, life: 1, maxLife: 1, type: 'fire_meteor' },
    { id: 'p4', x: 220, y: 100, vx: 300, vy: 0, speed: 300, damage: 18, isFriendly: true, life: 1, maxLife: 1, type: 'spine' },
    { id: 'p5', x: 260, y: 100, vx: -150, vy: 40, speed: 155, damage: 12, isFriendly: false, life: 1, maxLife: 1, type: 'acid' },
  ];
  renderer.renderProjectiles(ctx, projectiles);

  const particles: Particle[] = [
    { x: 100, y: 100, vx: 10, vy: -10, life: 0.5, maxLife: 1, color: '#fbbf24', size: 3.5 },
  ];
  renderer.renderParticles(ctx, particles);

  // 7. Dynamic lighting & screen-space atmosphere overlay
  renderer.renderDynamicLighting(ctx, ants, buildings, state);
  renderer.renderAtmosphereOverlay(ctx, state);

  assert.ok(calls.length > 100, 'Expected substantial draw operations from HighCraftRenderer');
});
