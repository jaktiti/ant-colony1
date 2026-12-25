/**
 * Unit Test for Unit Movement & Obstacle Avoidance Script
 * Tests navigation around a single simple obstacle block.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  navigateUnitWithAvoidance,
  findAStarPath,
  hasLineOfSight,
  hasClearPath,
  getWalkableTarget,
} from './pathfinding';
import { AntEntity, MapTile } from './types';
import { MAP_COLS, MAP_ROWS, TILE_SIZE } from './engine';

test('navigateUnitWithAvoidance navigates unit around a single obstacle wall to reach destination', () => {
  // Create an open 10x10 tile grid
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

  // Place a SINGLE SIMPLE OBSTACLE directly in the path:
  // Ant starts at tile (2, 5), target is at tile (6, 5)
  // Single wall obstacle placed at tile (4, 5)
  const obstacleCol = 4;
  const obstacleRow = 5;
  tiles[obstacleRow * MAP_COLS + obstacleCol].blocked = true;

  const startX = 2 * TILE_SIZE + TILE_SIZE / 2;
  const startY = 5 * TILE_SIZE + TILE_SIZE / 2;
  const targetX = 6 * TILE_SIZE + TILE_SIZE / 2;
  const targetY = 5 * TILE_SIZE + TILE_SIZE / 2;

  // Confirm direct line of sight is FALSE because of the single obstacle
  assert.equal(hasLineOfSight(startX, startY, targetX, targetY, tiles), false);

  // Check A* path finds waypoints avoiding the blocked tile
  const aStarPath = findAStarPath(startX, startY, targetX, targetY, tiles);
  assert.ok(aStarPath.length > 0);
  for (const wp of aStarPath) {
    const c = Math.floor(wp.x / TILE_SIZE);
    const r = Math.floor(wp.y / TILE_SIZE);
    assert.notEqual(c === obstacleCol && r === obstacleRow, true, 'Waypoint should never be inside the obstacle');
  }

  // Create an ant entity
  const ant: AntEntity = {
    id: 'test_ant_1',
    caste: 'soldier',
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    radius: 10,
    angle: 0,
    speed: 120,
    maxHp: 100,
    hp: 100,
    damage: 15,
    range: 30,
    attackCooldown: 0.8,
    lastAttackTime: 0,
    state: 'moving',
    targetPos: { x: targetX, y: targetY },
    targetEntityId: null,
    targetTileKey: null,
    carryingType: null,
    carryingAmount: 0,
    selected: false,
    legPhase: 0,
    hitFlashTimer: 0,
  };

  const dt = 1 / 60; // 60 FPS
  const stepDistance = ant.speed * dt;
  let steps = 0;
  const maxSteps = 400; // max ~6.6 seconds of simulated movement
  let arrived = false;

  while (steps++ < maxSteps && !arrived) {
    const res = navigateUnitWithAvoidance(ant, { x: targetX, y: targetY }, stepDistance, dt, tiles, 10);
    if (res.arrived) {
      arrived = true;
      break;
    }

    // Verify ant never enters the blocked obstacle tile
    const currentC = Math.floor(ant.x / TILE_SIZE);
    const currentR = Math.floor(ant.y / TILE_SIZE);
    assert.notEqual(
      currentC === obstacleCol && currentR === obstacleRow,
      true,
      `Ant entered obstacle at step ${steps} (${ant.x}, ${ant.y})`
    );
  }

  // Verify the unit successfully contoured around the obstacle and reached destination!
  assert.equal(arrived, true, 'Unit must reach target position after contouring around single obstacle');
  assert.ok(Math.hypot(ant.x - targetX, ant.y - targetY) <= 15);
});

test('getWalkableTarget redirects target outside of solid wall block', () => {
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

  // Block tile (5, 5)
  tiles[5 * MAP_COLS + 5].blocked = true;
  const blockedCenterX = 5 * TILE_SIZE + TILE_SIZE / 2;
  const blockedCenterY = 5 * TILE_SIZE + TILE_SIZE / 2;

  const target = getWalkableTarget(blockedCenterX, blockedCenterY, 10, tiles);
  const targetCol = Math.floor(target.x / TILE_SIZE);
  const targetRow = Math.floor(target.y / TILE_SIZE);

  assert.notEqual(targetCol === 5 && targetRow === 5, true, 'getWalkableTarget must not place target inside blocked wall');
});

test('hasClearPath returns false if route crosses solid wall block', () => {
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

  // Block tile (4, 4)
  tiles[4 * MAP_COLS + 4].blocked = true;

  const p1 = { x: 3 * TILE_SIZE + TILE_SIZE / 2, y: 4 * TILE_SIZE + TILE_SIZE / 2 };
  const p2 = { x: 5 * TILE_SIZE + TILE_SIZE / 2, y: 4 * TILE_SIZE + TILE_SIZE / 2 };

  // Ray crosses tile (4, 4)
  assert.equal(hasClearPath(p1.x, p1.y, p2.x, p2.y, 8, tiles), false);

  // Clear path vertically along column 3 (no walls in column 3)
  const p3 = { x: 3 * TILE_SIZE + TILE_SIZE / 2, y: 6 * TILE_SIZE + TILE_SIZE / 2 };
  assert.equal(hasClearPath(p1.x, p1.y, p3.x, p3.y, 8, tiles), true);
});
