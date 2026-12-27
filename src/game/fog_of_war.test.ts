/**
 * Ant Colony - StarCraft II Arcade Sim
 * Unit Tests for Dynamic Subterranean Fog of War (Brouillard de Guerre)
 * Validates dynamic field of vision masking, wall sight occlusion, and enemy shrouding
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, TILE_SIZE } from './engine';
import { MapTile } from './types';
import { DynamicFogTarget, FogState } from './fogOfWar';

// Mock minimal Canvas & 2D context for headless tests
function createMockCanvas(): HTMLCanvasElement {
  return {
    width: 1280,
    height: 800,
    getContext: () => ({
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      fillRect: () => {},
      clearRect: () => {},
      strokeRect: () => {},
      setTransform: () => {},
      resetTransform: () => {},
      drawImage: () => {},
      setLineDash: () => {},
      fillText: () => {},
    }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
}

function createTestEngine(): AntColonyEngine {
  const canvas = createMockCanvas();
  return new AntColonyEngine(canvas, {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  }, {
    mapSize: 'medium',
    mapLayout: 'random',
    playerTeam: 'red',
  });
}

test('Fog of War is enabled by default on engine initialization', () => {
  const engine = createTestEngine();
  assert.equal(engine.isFogOfWarEnabled, true, 'isFogOfWarEnabled should be true by default');
});

test('getPlayerVisionSources aggregates player Queen, friendly ants and buildings with appropriate vision radii', () => {
  const engine = createTestEngine();

  // Find Queen position
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red');
  assert.ok(queen, 'Player Queen must exist');

  const sources = engine.getPlayerVisionSources();
  assert.ok(sources.length > 0, 'Vision sources list must not be empty');

  // Queen must have a 300px vision aura
  const queenSource = sources.find((s) => Math.hypot(s.x - queen.x, s.y - queen.y) < 1);
  assert.ok(queenSource, 'Queen must be a vision source');
  assert.equal(queenSource.radius, 300, 'Queen vision radius should be 300px');
});

test('isPositionRevealedToPlayer returns true for points adjacent to Queen and false for distant caverns', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;

  // Point right next to Queen (within 30px)
  const isNearQueenRevealed = engine.isPositionRevealedToPlayer(queen.x + 20, queen.y);
  assert.equal(isNearQueenRevealed, true, 'Immediate area around Queen must be revealed');

  // Point far away in distant corner (e.g. at world coordinates 60, 60 if Queen is in center)
  const isFarCornerRevealed = engine.isPositionRevealedToPlayer(60, 60);
  assert.equal(isFarCornerRevealed, false, 'Distant unexplored corner must be shrouded in fog');
});

test('hasVisionLineOfSight and isPositionRevealedToPlayer stop at subterranean solid wall blocks', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;

  // Place a solid wall obstacle 1 tile away from Queen
  const wallCol = Math.floor(queen.x / TILE_SIZE) + 1;
  const wallRow = Math.floor(queen.y / TILE_SIZE);
  const wallTile = engine.getTile(wallCol, wallRow);
  if (wallTile) {
    wallTile.blocked = true;
    wallTile.type = 'wall_rock';
  }

  // Point on the other side of that solid wall block (2 tiles away)
  const targetX = (wallCol + 1) * TILE_SIZE + TILE_SIZE / 2;
  const targetY = wallRow * TILE_SIZE + TILE_SIZE / 2;

  const hasLos = engine.hasVisionLineOfSight(queen.x, queen.y, targetX, targetY);
  assert.equal(hasLos, false, 'Line of sight must be blocked by the solid wall block');
});

test('Toggling isFogOfWarEnabled to false reveals the entire subterranean map', () => {
  const engine = createTestEngine();

  // With fog enabled, distant corner is unrevealed
  assert.equal(engine.isPositionRevealedToPlayer(60, 60), false);

  // Disable fog of war
  engine.isFogOfWarEnabled = false;
  assert.equal(engine.isPositionRevealedToPlayer(60, 60), true, 'Disabling fog must reveal everything');
});

test('getVisionPolygon generates a 360-degree field of vision polygon that terminates at walls', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen')!;

  const poly = engine.getVisionPolygon(queen.x, queen.y, 250, 48);
  assert.equal(poly.length, 48, 'Should produce 48 polygon vertices for 48 rays');

  // Every vertex should be at most maxRadius away from origin
  for (const pt of poly) {
    const dist = Math.hypot(pt.x - queen.x, pt.y - queen.y);
    assert.ok(dist <= 250 + 1, 'Vision ray point should not exceed maxRadius');
  }
});

test('Classic RTS 3 distinct states: UNEXPLORED (0), EXPLORED (1), and VISIBLE (2)', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;
  const manager = engine.fogManager;

  // 1. Point right at Queen: ACTIVE VISION (FogState.VISIBLE = 2)
  const stateAtQueen = manager.getFogStateAt(queen.x, queen.y);
  assert.equal(stateAtQueen, 2, 'Active vision zone must have FogState.VISIBLE (2)');

  // 2. Far away point that was NEVER visited: TERRA INCOGNITA (FogState.UNEXPLORED = 0)
  const stateFar = manager.getFogStateAt(60, 60);
  assert.equal(stateFar, 0, 'Never-visited zone must have FogState.UNEXPLORED (0)');

  // 3. Simulate an area visited in the past that Queen moved away from:
  // Manually mark tile (5, 5) as explored in exploredGrid
  const testCol = 5;
  const testRow = 5;
  manager.exploredGrid[testRow * manager.cols + testCol] = 1;

  const testX = testCol * TILE_SIZE + TILE_SIZE / 2;
  const testY = testRow * TILE_SIZE + TILE_SIZE / 2;

  // Verify it is NOT in active vision (Queen is far away in center)
  assert.equal(manager.isPositionInActiveVision(testX, testY), false, 'Should not be in active vision');

  // But its state is EXPLORED (1) (in shadow / static fog)
  const stateExplored = manager.getFogStateAt(testX, testY);
  assert.equal(stateExplored, 1, 'Previously discovered zone out of active sight must have FogState.EXPLORED (1)');
});

test('DynamicFogTarget culls dynamic entities in UNEXPLORED and EXPLORED states, and enables only in VISIBLE state', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;
  const manager = engine.fogManager;

  // Case A: Enemy in active vision (near Queen) -> isVisible = true
  const visibleTarget = new DynamicFogTarget(queen.x + 30, queen.y);
  visibleTarget.updateFogVisibility(manager);
  assert.equal(visibleTarget.isVisible, true, 'Dynamic entity in active vision must be visible');
  assert.equal(visibleTarget.fogState, FogState.VISIBLE, 'Fog state must be VISIBLE');

  // Case B: Enemy in unexplored darkness -> isVisible = false (culled!)
  const unexpTarget = new DynamicFogTarget(60, 60);
  unexpTarget.updateFogVisibility(manager);
  assert.equal(unexpTarget.isVisible, false, 'Dynamic entity in unexplored darkness must be culled (isVisible = false)');
  assert.equal(unexpTarget.fogState, FogState.UNEXPLORED, 'Fog state must be UNEXPLORED');

  // Case C: Enemy in EXPLORED zone (in shadow) -> isVisible = false (culled!)
  // Even though terrain is known, dynamic enemy patrols in shadow must be hidden
  const testCol = 4;
  const testRow = 4;
  manager.exploredGrid[testRow * manager.cols + testCol] = 1;
  const exploredX = testCol * TILE_SIZE + TILE_SIZE / 2;
  const exploredY = testRow * TILE_SIZE + TILE_SIZE / 2;

  const shadowTarget = new DynamicFogTarget(exploredX, exploredY);
  shadowTarget.updateFogVisibility(manager);
  assert.equal(shadowTarget.isVisible, false, 'Dynamic enemy in explored shadow must be culled (Renderer.enabled = false)');
  assert.equal(shadowTarget.fogState, FogState.EXPLORED, 'Fog state must be EXPLORED');
});

test('FogOfWarManager caches O(1) tile state and bumps fogVersion only when visibility changes or cache invalidates', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;
  const manager = engine.fogManager;

  const qCol = Math.floor(queen.x / TILE_SIZE);
  const qRow = Math.floor(queen.y / TILE_SIZE);
  assert.equal(manager.getTileFogState(qCol, qRow), FogState.VISIBLE, 'Queen tile must be VISIBLE via O(1) lookup');
  assert.equal(manager.getTileFogState(0, 0), FogState.UNEXPLORED, 'Far corner tile must be UNEXPLORED via O(1) lookup');

  const v1 = manager.fogVersion;
  // Re-running update with identical stationary sources must not unnecessarily bump fogVersion
  manager.update(
    engine.getPlayerVisionSources(),
    (x, y, r, rays) => engine.getVisionPolygon(x, y, r, rays),
  );
  assert.equal(manager.fogVersion, v1, 'Stationary fog update should keep fogVersion unchanged');

  // Invalidating exploration cache (e.g. after wall break) must bump fogVersion
  manager.invalidateExplorationCache();
  assert.ok(manager.fogVersion > v1, 'invalidateExplorationCache must bump fogVersion');
});

test('Bordering cavern wall faces reveal cleanly while tiles behind solid walls stay strictly occluded', () => {
  const engine = createTestEngine();
  const queen = engine.ants.find((a) => a.caste === 'queen' && a.team === 'red')!;
  const qCol = Math.floor(queen.x / TILE_SIZE);
  const qRow = Math.floor(queen.y / TILE_SIZE);

  // Isolate Queen as the sole vision source centered on (qCol, qRow)
  engine.ants = [queen];
  engine.buildings = [];
  queen.x = qCol * TILE_SIZE + TILE_SIZE * 0.5;
  queen.y = qRow * TILE_SIZE + TILE_SIZE * 0.5;

  // Build a vertical solid wall curtain 1 tile to the east of the Queen (wallCol = qCol + 1)
  const wallCol = qCol + 1;
  for (let dr = -4; dr <= 4; dr++) {
    const wt = engine.getTile(wallCol, qRow + dr);
    if (wt) {
      wt.blocked = true;
      wt.type = 'wall_rock';
    }
  }
  // Ensure the tile directly behind the wall (wallCol + 1, qRow) is open
  const behindTile = engine.getTile(wallCol + 1, qRow);
  if (behindTile) {
    behindTile.blocked = false;
    behindTile.type = 'cleared';
  }

  // Re-initialize FogOfWarManager cleanly and run a fresh fog update
  engine.fogManager.init(engine.mapCols, engine.mapRows, engine.worldWidth, engine.worldHeight, TILE_SIZE);
  engine.fogManager.setLineOfSightChecker((x1, y1, x2, y2) => engine.hasVisionLineOfSight(x1, y1, x2, y2));
  engine.fogManager.setTileBlockedChecker((c, r) => {
    const t = engine.getTile(c, r);
    return !t || t.blocked;
  });
  engine.fogManager.update(
    engine.getPlayerVisionSources(),
    (ox, oy, r, rays) => engine.getVisionPolygon(ox, oy, r, rays)
  );

  // 1. LOS to the front face of the bordering wall itself must be true
  const wallCenterX = wallCol * TILE_SIZE + TILE_SIZE * 0.5;
  const wallCenterY = qRow * TILE_SIZE + TILE_SIZE * 0.5;
  assert.equal(
    engine.hasVisionLineOfSight(queen.x, queen.y, wallCenterX, wallCenterY),
    true,
    'Front face of a bordering wall tile must be in line of sight'
  );

  // 2. Bordering wall tile itself must be VISIBLE in the fog grid
  assert.equal(
    engine.fogManager.getTileFogState(wallCol, qRow),
    FogState.VISIBLE,
    'Bordering solid wall adjacent to visible open corridor must be revealed as VISIBLE'
  );

  // 3. Open tile directly BEHIND the solid wall curtain must remain strictly UNEXPLORED
  const behindCenterX = (wallCol + 1) * TILE_SIZE + TILE_SIZE * 0.5;
  assert.equal(
    engine.hasVisionLineOfSight(queen.x, queen.y, behindCenterX, wallCenterY),
    false,
    'Line of sight must remain blocked behind the solid wall curtain'
  );
  assert.equal(
    engine.fogManager.getTileFogState(wallCol + 1, qRow),
    FogState.UNEXPLORED,
    'Tile behind solid wall curtain must stay strictly UNEXPLORED'
  );
});


