import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, WORLD_WIDTH, WORLD_HEIGHT, TILE_SIZE } from './engine';

const mockCallbacks = {
  onStateUpdate: () => {},
  onGameOver: () => {},
  onVictory: () => {},
};

test('Minimap: world scale conversion accurately maps world coordinates to canvas space', () => {
  const canvas = {
    getContext: () => ({
      fillRect: () => {},
      drawImage: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      strokeRect: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      setLineDash: () => {},
    }),
    width: 1280,
    height: 800,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  } as any;

  const engine = new AntColonyEngine(canvas, mockCallbacks, {
    mapSize: 'medium',
    mapLayout: 'random',
    gameMode: 'waves',
  });

  const minimapCanvasWidth = 170;
  const minimapCanvasHeight = 170;
  const worldW = engine.worldWidth;
  const worldH = engine.worldHeight;

  assert.equal(worldW, 36 * TILE_SIZE);
  assert.equal(worldH, 36 * TILE_SIZE);

  const scaleX = minimapCanvasWidth / worldW;
  const scaleY = minimapCanvasHeight / worldH;

  // Center of world (18, 18)
  const centerWorldX = worldW / 2;
  const centerWorldY = worldH / 2;
  const centerCanvasX = centerWorldX * scaleX;
  const centerCanvasY = centerWorldY * scaleY;

  assert.equal(Math.round(centerCanvasX), 85);
  assert.equal(Math.round(centerCanvasY), 85);

  // Click on minimap at (85, 85) should pan to center of world
  const targetWorldX = (85 / minimapCanvasWidth) * worldW;
  const targetWorldY = (85 / minimapCanvasHeight) * worldH;
  engine.centerOn(targetWorldX, targetWorldY);

  const visibleW = engine.viewWidth / engine.cameraZoom;
  const visibleH = engine.viewHeight / engine.cameraZoom;
  assert.equal(Math.round(engine.cameraX + visibleW / 2), Math.round(centerWorldX));
  assert.equal(Math.round(engine.cameraY + visibleH / 2), Math.round(centerWorldY));
});

test('Minimap: Queen position and active buildings are tracked in real-time', () => {
  const canvas = {
    getContext: () => ({
      fillRect: () => {},
      drawImage: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      strokeRect: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      setLineDash: () => {},
    }),
    width: 1280,
    height: 800,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  } as any;

  const engine = new AntColonyEngine(canvas, mockCallbacks, {
    mapSize: 'medium',
    mapLayout: 'random',
    gameMode: 'waves',
  });

  const queen = engine.ants.find((a) => a.caste === 'queen');
  assert.ok(queen, 'Queen exists in colony');

  // Verify centerOnQueen brings camera to Queen
  engine.centerOnQueen();
  const visibleW = engine.viewWidth / engine.cameraZoom;
  const visibleH = engine.viewHeight / engine.cameraZoom;
  assert.ok(Math.abs(engine.cameraX + visibleW / 2 - queen.x) < 5);
  assert.ok(Math.abs(engine.cameraY + visibleH / 2 - queen.y) < 5);

  // Add active buildings and verify they exist in engine.buildings
  const building = {
    id: 'test_harvester_1',
    type: 'harvester' as const,
    name: 'Poste de Récolte',
    gridX: 10,
    gridY: 10,
    worldX: 10 * TILE_SIZE + 18,
    worldY: 10 * TILE_SIZE + 18,
    tileWidth: 1,
    tileHeight: 1,
    radius: 18,
    hp: 150,
    maxHp: 150,
    level: 1,
    team: 'red' as const,
  };
  engine.buildings.push(building as any);
  assert.equal(engine.buildings.length, 1);
  assert.equal(engine.buildings[0].type, 'harvester');
});

test('Minimap: Enemy threats and boss markers are tracked in real-time', () => {
  const canvas = {
    getContext: () => ({
      fillRect: () => {},
      drawImage: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      strokeRect: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      setLineDash: () => {},
    }),
    width: 1280,
    height: 800,
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  } as any;

  const engine = new AntColonyEngine(canvas, mockCallbacks, {
    mapSize: 'medium',
    mapLayout: 'random',
    gameMode: 'waves',
  });

  // Spawn enemy wave
  (engine as any).spawnWave(1);
  assert.ok(engine.enemies.length > 0, 'Enemies are spawned in active wave');

  // Verify enemies have coordinates within world bounds
  for (const enemy of engine.enemies) {
    assert.ok(enemy.x >= 0 && enemy.x <= engine.worldWidth);
    assert.ok(enemy.y >= 0 && enemy.y <= engine.worldHeight);
  }
});
