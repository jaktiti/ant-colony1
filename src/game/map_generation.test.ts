import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP_SIZES, MAP_LAYOUTS, MapSizeId, MapLayoutId, MapTile } from './types';
import { AntColonyEngine, TILE_SIZE } from './engine';
import { countFloatingWallIslands, MIN_BORDER_WALL_DEPTH } from './mapGenerator';

// Mock minimal canvas for headless node test environment
function createMockCanvas(): HTMLCanvasElement {
  const mockCanvas = {
    getContext: () => ({
      resetTransform: () => {},
      scale: () => {},
      fillRect: () => {},
      clearRect: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      save: () => {},
      restore: () => {},
      setLineDash: () => {},
      fillText: () => {},
      drawImage: () => {},
      measureText: () => ({ width: 50 }),
    }),
    getBoundingClientRect: () => ({ width: 1280, height: 800, left: 0, top: 0 }),
    width: 1280,
    height: 800,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
  return mockCanvas;
}

test('Map size definitions are strictly square with 4 sizes: 28x28, 36x36, 44x44, 65x65', () => {
  assert.equal(MAP_SIZES.small.gridSize, 28);
  assert.equal(MAP_SIZES.small.worldSize, 28 * 60);

  assert.equal(MAP_SIZES.medium.gridSize, 36);
  assert.equal(MAP_SIZES.medium.worldSize, 36 * 60);

  assert.equal(MAP_SIZES.large.gridSize, 44);
  assert.equal(MAP_SIZES.large.worldSize, 44 * 60);

  assert.equal(MAP_SIZES.colossal.gridSize, 65);
  assert.equal(MAP_SIZES.colossal.worldSize, 65 * 60);

  const keys = Object.keys(MAP_SIZES);
  assert.equal(keys.length, 4, 'Exactly 4 map size choices must be proposed including colossal 65x65');
});

test('Map layout configurations include random and fixed generations', () => {
  assert.equal(MAP_LAYOUTS.random.category, 'random');
  assert.equal(MAP_LAYOUTS.fixed_radial.category, 'fixed');
  assert.equal(MAP_LAYOUTS.fixed_bastions.category, 'fixed');
});

test('All size and layout combinations guarantee an empty cleared zone at the center', () => {
  const sizes: MapSizeId[] = ['small', 'medium', 'large', 'colossal'];
  const layouts: MapLayoutId[] = ['random', 'fixed_radial', 'fixed_bastions'];

  for (const s of sizes) {
    for (const l of layouts) {
      const mockCanvas = createMockCanvas();
      const engine = new AntColonyEngine(
        mockCanvas,
        {
          onStateUpdate: () => {},
          onGameOver: () => {},
          onVictory: () => {},
        },
        {
          mapSize: s,
          mapLayout: l,
        }
      );

      // Verify square map dimensions
      assert.equal(engine.mapCols, engine.mapRows, `${s}/${l}: map must be square`);
      assert.equal(engine.worldWidth, engine.worldHeight, `${s}/${l}: worldWidth must equal worldHeight`);
      assert.equal(engine.mapTiles.length, engine.mapCols * engine.mapRows, `${s}/${l}: tile count must equal cols * rows`);

      // Verify the mandatory constraint: center is completely empty and cleared
      let emptyCenterTiles = 0;
      for (let r = engine.centerMinRow; r <= engine.centerMaxRow; r++) {
        for (let c = engine.centerMinCol; c <= engine.centerMaxCol; c++) {
          const tile = engine.getTile(c, r);
          assert.ok(tile, `Tile at ${c},${r} must exist`);
          assert.equal(tile.blocked, false, `Tile at center (${c},${r}) must not be blocked (${s}/${l})`);
          assert.equal(tile.hasMucus, false, `Tile at center (${c},${r}) must have NO mucus (${s}/${l})`);
          assert.equal(tile.type, 'cleared', `Tile at center (${c},${r}) must be cleared (${s}/${l})`);
          emptyCenterTiles++;
        }
      }
      assert.ok(emptyCenterTiles >= 25, `Center clearing must contain multiple tiles (found ${emptyCenterTiles})`);

      // Verify resources spawn strictly in central empty zone
      assert.ok(engine.resources.length > 0, `Initial resources must spawn`);
      for (const res of engine.resources) {
        const col = Math.floor(res.x / TILE_SIZE);
        const row = Math.floor(res.y / TILE_SIZE);
        assert.ok(
          col >= engine.centerMinCol && col <= engine.centerMaxCol &&
          row >= engine.centerMinRow && row <= engine.centerMaxRow,
          `Resource at ${col},${row} must be within central clearing`
        );
      }

      // Verify all 4 team bases are positioned within world boundaries
      const teams: ('red' | 'blue' | 'green' | 'purple')[] = ['red', 'blue', 'green', 'purple'];
      for (const t of teams) {
        const base = engine.getTeamBase(t);
        assert.ok(base.x > 0 && base.x < engine.worldWidth, `${t} base X must be inside world`);
        assert.ok(base.y > 0 && base.y < engine.worldHeight, `${t} base Y must be inside world`);
      }
    }
  }
});

test('Outer map borders feature randomized organic cavern walls', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      mapSize: 'medium',
      mapLayout: 'random',
    }
  );

  // Outer border ring (col 0 or row 0 or col max or row max) must be impenetrable
  for (let c = 0; c < engine.mapCols; c++) {
    const topTile = engine.getTile(c, 0);
    const bottomTile = engine.getTile(c, engine.mapRows - 1);
    assert.equal(topTile?.blocked, true);
    assert.equal(bottomTile?.blocked, true);
  }

  // Ring 1 (1 tile from edge) has solid rock/dirt
  let borderWallCount = 0;
  for (let c = 1; c < engine.mapCols - 1; c++) {
    const tile = engine.getTile(c, 1);
    if (tile?.blocked) borderWallCount++;
  }
  assert.ok(borderWallCount > engine.mapCols * 0.7, 'Perimeter edge must contain cavern walls');
});

test('Queen spawns randomly strictly in the cleared central zone without mucus', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      mapSize: 'medium',
      mapLayout: 'random',
    }
  );

  const queen = engine.ants.find((a) => a.caste === 'queen');
  assert.ok(queen, 'Queen must spawn');

  // Verify Queen position is in the non-mucus cleared area
  const col = Math.floor(queen.x / TILE_SIZE);
  const row = Math.floor(queen.y / TILE_SIZE);
  const tile = engine.getTile(col, row);

  assert.ok(tile, `Tile under queen at (${col},${row}) must exist`);
  assert.equal(tile.hasMucus, false, 'Queen must spawn in zone WITHOUT mucus');
  assert.equal(tile.blocked, false, 'Queen must spawn on unblocked walkable terrain');
  assert.equal(tile.type, 'cleared', 'Queen must spawn on cleared terrain');
});

test('CTF: Only combat units can carry flag, and flag must be delivered to the Queen', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      gameMode: 'ctf',
      playerTeam: 'red',
      mapSize: 'medium',
    }
  );

  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;
  assert.ok(queen);

  // Position flag in center
  engine.ctfState.flagPos = { x: 500, y: 500 };
  engine.ctfState.flagCarrierId = null;

  // 1. Worker touches flag: should NOT pick it up
  const worker = engine.createAnt('worker', 500, 500, { team: 'red' });
  engine.ants.push(worker);
  (engine as any).updateCTFLogic(0.016);
  assert.equal(engine.ctfState.flagCarrierId, null, 'Worker cannot pick up CTF flag');
  assert.equal(Boolean(worker.hasFlag), false);

  // 2. Queen touches flag: should NOT pick it up
  queen.x = 500;
  queen.y = 500;
  (engine as any).updateCTFLogic(0.016);
  assert.equal(engine.ctfState.flagCarrierId, null, 'Queen cannot pick up CTF flag');
  assert.equal(Boolean(queen.hasFlag), false);

  // 3. Combat unit (Soldier) touches flag: MUST pick it up
  const soldier = engine.createAnt('soldier', 500, 500, { team: 'red' });
  engine.ants.push(soldier);
  (engine as any).updateCTFLogic(0.016);
  assert.equal(engine.ctfState.flagCarrierId, soldier.id, 'Soldier (combat unit) picks up flag');
  assert.equal(soldier.hasFlag, true);

  // Move queen away
  queen.x = 1000;
  queen.y = 1000;

  // Move soldier to queen: should deliver and score
  soldier.x = 1010;
  soldier.y = 1010;
  const initialScore = engine.ctfState.scores.red || 0;
  (engine as any).updateCTFLogic(0.016);

  assert.equal(engine.ctfState.scores.red, initialScore + 1, 'Delivering flag to Queen must increment score');
  assert.equal(engine.ctfState.flagCarrierId, null, 'Flag must be reset after scoring');
  assert.equal(soldier.hasFlag, false);
});

test('Enemies detect buildings within field of vision and attack/destroy them', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      mapSize: 'medium',
    }
  );

  // Clear map so line of sight is unobstructed
  for (const t of engine.mapTiles) {
    t.blocked = false;
  }

  // Create a building with low HP
  const building = {
    id: 'test_nest',
    type: 'defense_nest' as const,
    gridX: 10,
    gridY: 10,
    worldX: 10 * TILE_SIZE + 30,
    worldY: 10 * TILE_SIZE + 30,
    tileWidth: 2,
    tileHeight: 2,
    radius: 24,
    hp: 15,
    maxHp: 100,
    level: 1,
    team: 'red' as const,
  };
  engine.buildings.push(building as any);

  // Spawn an enemy close to the building (within vision range 220px)
  const enemy = {
    id: 'test_enemy',
    type: 'termite' as const,
    name: 'Termite Pillarde',
    x: building.worldX + 25,
    y: building.worldY,
    vx: 0,
    vy: 0,
    radius: 10,
    angle: Math.PI,
    speed: 90,
    maxHp: 50,
    hp: 50,
    damage: 25,
    range: 30,
    visionRange: 240,
    attackCooldown: 0.1,
    lastAttackTime: 0,
    targetPos: null,
    targetAntId: null,
    targetBuildingId: null,
    spottedTargetType: null,
    telegraphTimer: 0,
    isTelegraphing: false,
    hitFlashTimer: 0,
    bountyFood: 15,
    armor: 1,
  };
  engine.enemies = [enemy as any];

  // Run enemy update logic
  (engine as any).updateEnemies(0.016);
  assert.equal(enemy.targetBuildingId, building.id, 'Enemy must spot building in field of vision');

  // Trigger attack
  enemy.lastAttackTime = 0;
  (engine as any).updateEnemies(0.016);
  if (enemy.isTelegraphing) {
    enemy.telegraphTimer = 0;
    (engine as any).updateEnemies(0.016);
  }

  // Building must have taken damage or been destroyed
  const stillExists = engine.buildings.some((b) => b.id === 'test_nest');
  assert.equal(stillExists, false, 'Building must be destroyed when reduced to 0 HP');
});

test('Field of vision is a 360-degree circle around unit that stops at blocks', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      mapSize: 'medium',
      mapLayout: 'random',
    }
  );

  const centerX = engine.worldWidth / 2;
  const centerY = engine.worldHeight / 2;
  const visionRadius = 240;

  // 1. In open center clearing with no obstacles nearby, rays reach full visionRadius
  const openPoly = engine.getVisionPolygon(centerX, centerY, 50, 32);
  assert.equal(openPoly.length, 32);
  for (const pt of openPoly) {
    const dist = Math.hypot(pt.x - centerX, pt.y - centerY);
    assert.ok(Math.abs(dist - 50) < 10, 'In open clearing, vision rays reach max radius');
  }

  // 2. Place a solid wall block 40px to the right
  const wallCol = Math.floor((centerX + 40) / TILE_SIZE);
  const wallRow = Math.floor(centerY / TILE_SIZE);
  const wallTile = engine.getTile(wallCol, wallRow);
  if (wallTile) {
    wallTile.blocked = true;
    wallTile.type = 'wall_rock';
  }

  // Cast rays towards the wall
  const obstructedPoly = engine.getVisionPolygon(centerX, centerY, 150, 32);
  // Find point in the direction of the wall (angle close to 0)
  const rightPoint = obstructedPoly[0]; // angle 0 = pointing directly right (+X)
  const distRight = Math.hypot(rightPoint.x - centerX, rightPoint.y - centerY);
  assert.ok(distRight < 150, 'Field of vision must stop at the wall block and not pass through it');
});

test('Map has no pre-broken base burrows outside central clearing and altars are removed', () => {
  const mockCanvas = createMockCanvas();
  const engine = new AntColonyEngine(
    mockCanvas,
    {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    },
    {
      mapSize: 'medium',
      mapLayout: 'random',
    }
  );

  // Verify no base altars exist in engine
  assert.equal((engine as any).renderAltars, undefined, 'renderAltars method must be removed');

  // Verify that any tile outside the central clearing was not artificially carved with pre-existing mucus
  const tilesWithMucusOutsideCenter = engine.mapTiles.filter((t) => {
    const inCenter =
      t.col >= engine.centerMinCol &&
      t.col <= engine.centerMaxCol &&
      t.row >= engine.centerMinRow &&
      t.row <= engine.centerMaxRow;
    return !inCenter && t.hasMucus;
  });

  assert.equal(
    tilesWithMucusOutsideCenter.length,
    0,
    'There must be no pre-broken base zones with pre-carved mucus outside the center'
  );
});

test('Organic map generator guarantees ZERO floating islands, >= 7 solid blocks from every edge, and non-linear inner borders', () => {
  assert.equal(MIN_BORDER_WALL_DEPTH, 7);
  const sizes: MapSizeId[] = ['small', 'medium', 'large', 'colossal'];

  for (const s of sizes) {
    // Run multiple randomized generations per size to verify structural invariants hold every time
    for (let attempt = 0; attempt < 4; attempt++) {
      const mockCanvas = createMockCanvas();
      const engine = new AntColonyEngine(
        mockCanvas,
        {
          onStateUpdate: () => {},
          onGameOver: () => {},
          onVictory: () => {},
        },
        {
          mapSize: s,
          mapLayout: 'random',
        }
      );

      // 1. ZERO floating islands: every solid dirt/rock tile must be 4-connected to the map border
      const islandTiles = countFloatingWallIslands(engine.mapTiles, engine.mapCols, engine.mapRows);
      assert.equal(
        islandTiles,
        0,
        `${s} (run ${attempt}): Expected 0 floating wall island tiles, found ${islandTiles}`
      );

      // 2. Minimum 7 solid blocks from EVERY edge (distToEdge < 7 => blocked === true)
      for (const t of engine.mapTiles) {
        const distToEdge = Math.min(
          t.col,
          t.row,
          engine.mapCols - 1 - t.col,
          engine.mapRows - 1 - t.row
        );
        if (distToEdge < MIN_BORDER_WALL_DEPTH) {
          assert.equal(
            t.blocked,
            true,
            `${s} (run ${attempt}): Tile (${t.col},${t.row}) has distToEdge=${distToEdge} < 7 and MUST be solid wall`
          );
        }
      }

      // 3. Non-linear inner border: measure top wall depth along inner columns; must have >= 2 distinct depths on medium/large/colossal
      if (s !== 'small') {
        const topDepths = new Set<number>();
        for (let c = MIN_BORDER_WALL_DEPTH; c < engine.mapCols - MIN_BORDER_WALL_DEPTH; c++) {
          let depth = 0;
          while (depth < engine.mapRows && engine.getTile(c, depth)?.blocked) {
            depth++;
          }
          topDepths.add(depth);
        }
        assert.ok(
          topDepths.size >= 2,
          `${s} (run ${attempt}): Top wall profile must be non-linear (found depths: ${Array.from(topDepths).join(', ')})`
        );
      }
    }
  }
});



