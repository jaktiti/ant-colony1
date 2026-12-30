/**
 * Unit & Integration Tests for:
 * 1. Classic Rally Points (single destination: attack-move & guard, not patrol)
 * 2. Multi-Point Patrol Routes (min 2 pts required; 1st point A alone is NOT a patrol; units loop A -> B -> C -> D -> A)
 * 3. Android / Touch Support Bastion Linking & Touch Multi-Point Patrol Placement
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { AntColonyEngine, TILE_SIZE, isUnitProductionBuilding } from './engine';

function createMockCanvas(): HTMLCanvasElement {
  return {
    width: 1280,
    height: 800,
    style: { cursor: 'default' },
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

function clearMucusRect(engine: AntColonyEngine, colStart: number, rowStart: number, w: number, h: number) {
  for (let r = rowStart; r < rowStart + h; r++) {
    for (let c = colStart; c < colStart + w; c++) {
      const tile = engine.getTile(c, r);
      if (tile) {
        tile.blocked = false;
        tile.hasMucus = true;
      }
    }
  }
}

function worldToScreen2D(engine: AntColonyEngine, worldX: number, worldY: number) {
  return {
    x: (worldX - engine.cameraX) * engine.cameraZoom,
    y: (worldY - engine.cameraY) * engine.cameraZoom,
  };
}

test('isUnitProductionBuilding identifies only military unit production buildings', () => {
  assert.equal(isUnitProductionBuilding('soldier_chamber'), true);
  assert.equal(isUnitProductionBuilding('spitter_den'), true);
  assert.equal(isUnitProductionBuilding('titan_chamber'), true);

  assert.equal(isUnitProductionBuilding('turret'), false);
  assert.equal(isUnitProductionBuilding('support_bastion'), false);
  assert.equal(isUnitProductionBuilding('harvester'), false);
  assert.equal(isUnitProductionBuilding('storage_depot'), false);
  assert.equal(isUnitProductionBuilding('defense_nest'), false);
});

test('Classic rally point (right-click or Rallier mode) dispatches new units via attack_move (NOT patrol) and clearing stops dispatch', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  clearMucusRect(engine, 11, 11, 10, 8);
  engine.colonyResources.food = 1500;
  engine.colonyResources.maxPopulation = 60;

  assert.equal(engine.constructBuilding('soldier_chamber', 13, 13), true);
  const barracks = engine.buildings.find((b) => b.type === 'soldier_chamber')!;
  assert.ok(barracks);

  // Right-click ground while barracks selected -> sets CLASSIC rally point
  engine.ants.forEach((a) => (a.selected = false));
  engine.selectedBuilding = barracks;
  const rallyX = 17 * TILE_SIZE + TILE_SIZE / 2;
  const rallyY = 14 * TILE_SIZE + TILE_SIZE / 2;
  engine.handleRightClick(rallyX, rallyY);

  assert.ok(barracks.rallyPoint, 'Right-click on ground sets classic rallyPoint');
  assert.equal(barracks.patrolRallyPoints?.length || 0, 0, 'Classic rally must not set patrol waypoints');

  // Purchase +1 Soldier -> must attack_move to rally point (NOT patrol)
  const beforeIds = new Set(barracks.spawnedUnitIds);
  assert.equal(engine.upgradeBuildingAntCapacity(barracks.id), true);
  const newSoldierId = barracks.spawnedUnitIds.find((id) => !beforeIds.has(id))!;
  const newSoldier = engine.ants.find((a) => a.id === newSoldierId)!;
  assert.equal(newSoldier.commandMode, 'attack_move');
  assert.equal(newSoldier.patrolWaypoints, null);
  assert.ok(newSoldier.targetPos);
  assert.ok(Math.hypot(newSoldier.targetPos!.x - rallyX, newSoldier.targetPos!.y - rallyY) < 40);

  // Clear classic rally point -> next purchased soldier stays default auto
  assert.equal(engine.clearBuildingRallyPoint(barracks.id), true);
  assert.equal(barracks.rallyPoint, null);

  const beforeIds2 = new Set(barracks.spawnedUnitIds);
  assert.equal(engine.upgradeBuildingAntCapacity(barracks.id), true);
  const idleSoldierId = barracks.spawnedUnitIds.find((id) => !beforeIds2.has(id))!;
  const idleSoldier = engine.ants.find((a) => a.id === idleSoldierId)!;
  assert.notEqual(idleSoldier.commandMode, 'attack_move');
  assert.notEqual(idleSoldier.commandMode, 'patrol');
});

test('Multi-point patrol requires >= 2 waypoints (1st point A alone is NOT a patrol) and loops strictly A -> B -> C -> D -> A', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  clearMucusRect(engine, 11, 11, 12, 10);
  engine.colonyResources.food = 2000;
  engine.colonyResources.maxPopulation = 60;

  assert.equal(engine.constructBuilding('soldier_chamber', 12, 14), true);
  const barracks = engine.buildings.find((b) => b.type === 'soldier_chamber')!;

  // Enter multi-point patrol placement mode and place ONLY Point A
  assert.equal(engine.enterRallyPointMode(barracks.id, 'patrol'), true);
  assert.equal(engine.rallyPlacementMode, 'patrol');

  const ptA = { x: 15 * TILE_SIZE + 30, y: 13 * TILE_SIZE + 30 };
  const ptB = { x: 19 * TILE_SIZE + 30, y: 13 * TILE_SIZE + 30 };
  const ptC = { x: 19 * TILE_SIZE + 30, y: 17 * TILE_SIZE + 30 };
  const ptD = { x: 15 * TILE_SIZE + 30, y: 17 * TILE_SIZE + 30 };

  assert.equal(engine.addPatrolRallyWaypoint(barracks.id, ptA.x, ptA.y), 1);
  assert.equal(
    barracks.patrolRallyPoints?.length || 0,
    0,
    'Point A alone must NOT activate a patrol route (minimum 2 points required)'
  );

  // Finishing after only 1 point must discard the incomplete point without creating a patrol
  assert.equal(engine.finishPatrolRallyMode(), false);
  assert.equal(barracks.patrolRallyPoints?.length || 0, 0);

  // Now enter patrol mode again and place A -> B -> C -> D
  assert.equal(engine.enterRallyPointMode(barracks.id, 'patrol'), true);
  assert.equal(engine.addPatrolRallyWaypoint(barracks.id, ptA.x, ptA.y), 1);
  assert.equal(barracks.patrolRallyPoints?.length || 0, 0);

  assert.equal(engine.addPatrolRallyWaypoint(barracks.id, ptB.x, ptB.y), 2);
  assert.equal(barracks.patrolRallyPoints?.length, 2, 'Placing Point B activates the patrol route');

  assert.equal(engine.addPatrolRallyWaypoint(barracks.id, ptC.x, ptC.y), 3);
  assert.equal(engine.addPatrolRallyWaypoint(barracks.id, ptD.x, ptD.y), 4);
  assert.equal(engine.finishPatrolRallyMode(), true);
  assert.equal(engine.rallyPointSourceId, null);
  assert.equal(barracks.patrolRallyPoints?.length, 4);

  // Purchase +1 Soldier -> must spawn with 4-point patrol route starting at Point A (index 0)
  const beforeIds = new Set(barracks.spawnedUnitIds);
  assert.equal(engine.upgradeBuildingAntCapacity(barracks.id), true);
  const soldierId = barracks.spawnedUnitIds.find((id) => !beforeIds.has(id))!;
  const soldier = engine.ants.find((a) => a.id === soldierId)!;

  assert.equal(soldier.commandMode, 'patrol');
  assert.equal(soldier.patrolWaypoints?.length, 4);
  assert.equal(soldier.patrolWaypointIndex, 0);
  assert.ok(Math.hypot(soldier.targetPos!.x - ptA.x, soldier.targetPos!.y - ptA.y) < 35);

  // Verify A -> B -> C -> D -> A loop progression on arrival!
  const updateAnts = (dt: number) => (engine as unknown as { updateAnts: (dt: number) => void }).updateAnts(dt);
  const waypoints = soldier.patrolWaypoints!;

  // Teleport soldier onto A -> must advance to B (index 1)
  soldier.x = waypoints[0].x;
  soldier.y = waypoints[0].y;
  updateAnts(0.05);
  assert.equal(soldier.patrolWaypointIndex, 1, 'Arriving at Point A must advance to Point B');

  // Teleport soldier onto B -> must advance to C (index 2)
  soldier.x = waypoints[1].x;
  soldier.y = waypoints[1].y;
  updateAnts(0.05);
  assert.equal(soldier.patrolWaypointIndex, 2, 'Arriving at Point B must advance to Point C');

  // Teleport soldier onto C -> must advance to D (index 3)
  soldier.x = waypoints[2].x;
  soldier.y = waypoints[2].y;
  updateAnts(0.05);
  assert.equal(soldier.patrolWaypointIndex, 3, 'Arriving at Point C must advance to Point D');

  // Teleport soldier onto D -> must loop back to A (index 0)
  soldier.x = waypoints[3].x;
  soldier.y = waypoints[3].y;
  updateAnts(0.05);
  assert.equal(soldier.patrolWaypointIndex, 0, 'Arriving at Point D must loop back to Point A');
});

test('Titan Chamber multi-point patrol dispatches newly forged Titan onto A -> B -> C patrol on hatch', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  clearMucusRect(engine, 11, 11, 10, 8);
  engine.colonyResources.food = 1500;
  engine.colonyResources.maxPopulation = 60;

  assert.equal(engine.constructBuilding('titan_chamber', 12, 13), true);
  const chamber = engine.buildings.find((b) => b.type === 'titan_chamber')!;
  assert.ok(chamber);

  const route = [
    { x: 16 * TILE_SIZE + 30, y: 13 * TILE_SIZE + 30 },
    { x: 19 * TILE_SIZE + 30, y: 13 * TILE_SIZE + 30 },
    { x: 18 * TILE_SIZE + 30, y: 16 * TILE_SIZE + 30 },
  ];
  assert.equal(engine.setBuildingPatrolRoute(chamber.id, route), true);
  assert.equal(engine.buyTitan(chamber.id), true);

  chamber.titanProductionTimer = 0.05;
  (engine as unknown as { updateBuildings: (dt: number) => void }).updateBuildings(0.1);

  const titan = engine.ants.find((a) => a.caste === 'titan' && a.assignedBuildingId === chamber.id)!;
  assert.ok(titan);
  assert.equal(titan.commandMode, 'patrol');
  assert.equal(titan.patrolWaypoints?.length, 3);
  assert.equal(titan.patrolWaypointIndex, 0);
});

test('Android touch tap reliably links and unlinks adjacent buildings in Support Bastion link mode across all touch modes', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  clearMucusRect(engine, 12, 12, 7, 6);
  engine.colonyResources.food = 2000;
  engine.colonyResources.maxPopulation = 60;

  assert.equal(engine.constructBuilding('support_bastion', 14, 14), true);
  assert.equal(engine.constructBuilding('turret', 15, 14), true);
  assert.equal(engine.constructBuilding('soldier_chamber', 13, 14), true);

  const bastion = engine.buildings.find((b) => b.type === 'support_bastion')!;
  const turret = engine.buildings.find((b) => b.type === 'turret')!;
  const barracks = engine.buildings.find((b) => b.type === 'soldier_chamber')!;

  engine.cameraZoom = 1.0;
  engine.cameraX = bastion.worldX - 640;
  engine.cameraY = bastion.worldY - 400;

  engine.selectedBuilding = bastion;
  assert.equal(engine.enterSupportLinkMode(bastion.id), true);

  engine.setTouchMode('select');
  const turretScreen = worldToScreen2D(engine, turret.worldX, turret.worldY);
  engine.handleTouchTapAtScreen(turretScreen.x, turretScreen.y);

  assert.ok(bastion.linkedBuildingIds?.includes(turret.id));
  assert.equal(engine.selectedBuilding?.id, bastion.id);
  assert.equal(engine.supportLinkSourceId, bastion.id);

  engine.setTouchMode('pan');
  const barracksScreen = worldToScreen2D(engine, barracks.worldX - 18, barracks.worldY + 14);
  engine.handleTouchTapAtScreen(barracksScreen.x, barracksScreen.y);
  assert.equal(bastion.linkedBuildingIds?.length, 2);

  engine.handleTouchTapAtScreen(turretScreen.x, turretScreen.y);
  assert.equal(bastion.linkedBuildingIds?.length, 1);

  const emptyScreen = worldToScreen2D(engine, 17 * TILE_SIZE + 30, 16 * TILE_SIZE + 30);
  engine.handleTouchTapAtScreen(emptyScreen.x, emptyScreen.y);
  assert.equal(engine.supportLinkSourceId, null);
});

test('Android touch taps place both Classic Rally Point and Multi-Point Patrol (A -> B -> C) on Spitter Den', () => {
  const engine = new AntColonyEngine(createMockCanvas(), {
    onStateUpdate: () => {},
    onGameOver: () => {},
    onVictory: () => {},
  });

  clearMucusRect(engine, 11, 11, 10, 8);
  engine.colonyResources.food = 1500;
  engine.colonyResources.maxPopulation = 60;

  assert.equal(engine.constructBuilding('spitter_den', 12, 13), true);
  const den = engine.buildings.find((b) => b.type === 'spitter_den')!;

  engine.cameraZoom = 1.0;
  engine.cameraX = den.worldX - 640;
  engine.cameraY = den.worldY - 400;
  engine.selectedBuilding = den;

  // 1. Classic rally via touch
  assert.equal(engine.enterRallyPointMode(den.id, 'rally'), true);
  const rallyDest = worldToScreen2D(engine, 16 * TILE_SIZE + 30, 14 * TILE_SIZE + 30);
  engine.handleTouchTapAtScreen(rallyDest.x, rallyDest.y);
  assert.equal(engine.rallyPointSourceId, null);
  assert.ok(den.rallyPoint);

  // 2. Multi-point patrol via touch (A -> B -> C)
  assert.equal(engine.enterRallyPointMode(den.id, 'patrol'), true);
  const sA = worldToScreen2D(engine, 15 * TILE_SIZE + 30, 13 * TILE_SIZE + 30);
  const sB = worldToScreen2D(engine, 18 * TILE_SIZE + 30, 13 * TILE_SIZE + 30);
  const sC = worldToScreen2D(engine, 18 * TILE_SIZE + 30, 16 * TILE_SIZE + 30);

  engine.handleTouchTapAtScreen(sA.x, sA.y);
  assert.equal(engine.patrolDraftPoints.length, 1);
  assert.equal(den.patrolRallyPoints?.length || 0, 0, 'After tapping only A, patrol is not active yet');
  assert.ok(den.rallyPoint, 'Existing classic rally stays untouched until Point B is placed');

  engine.handleTouchTapAtScreen(sB.x, sB.y);
  assert.equal(den.patrolRallyPoints?.length, 2);
  assert.equal(den.rallyPoint, null, 'Committing patrol route replaces classic rally point');

  engine.handleTouchTapAtScreen(sC.x, sC.y);
  assert.equal(den.patrolRallyPoints?.length, 3);
  assert.equal(engine.finishPatrolRallyMode(), true);

  const beforeIds = new Set(den.spawnedUnitIds);
  assert.equal(engine.upgradeBuildingAntCapacity(den.id), true);
  const newSpitterId = den.spawnedUnitIds.find((id) => !beforeIds.has(id))!;
  const newSpitter = engine.ants.find((a) => a.id === newSpitterId)!;
  assert.equal(newSpitter.commandMode, 'patrol');
  assert.equal(newSpitter.patrolWaypoints?.length, 3);
});
