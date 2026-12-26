/**
 * Ant Colony - StarCraft II Arcade Sim
 * A* Grid Pathfinding & Smooth Wall-Contouring Steering System
 */

import { MapTile, AntEntity, Vector2D } from './types';
import { WORLD_WIDTH, WORLD_HEIGHT, TILE_SIZE, MAP_COLS, MAP_ROWS } from './engine';

export interface GridCoord {
  col: number;
  row: number;
}

export interface PathNode {
  col: number;
  row: number;
  g: number;
  h: number;
  f: number;
  parent: PathNode | null;
}

const NEIGHBOR_OFFSETS = [
  { dc: 1, dr: 0, cost: 1.0 },
  { dc: -1, dr: 0, cost: 1.0 },
  { dc: 0, dr: 1, cost: 1.0 },
  { dc: 0, dr: -1, cost: 1.0 },
  { dc: 1, dr: 1, cost: 1.414 },
  { dc: -1, dr: 1, cost: 1.414 },
  { dc: 1, dr: -1, cost: 1.414 },
  { dc: -1, dr: -1, cost: 1.414 },
] as const;

const CONTOUR_TEST_ANGLES = [
  0,
  0.35,  // ~20 deg
  -0.35,
  0.7,   // ~40 deg
  -0.7,
  1.05,  // ~60 deg
  -1.05,
  1.4,   // ~80 deg
  -1.4,
  1.75,  // ~100 deg
  -1.75,
  2.1,   // ~120 deg
  -2.1,
] as const;

/**
 * Returns dimensions of the map grid based on mapTiles length (supporting square 28x28, 36x36, 44x44)
 */
export function getMapDimensions(mapTiles: MapTile[]): {
  cols: number;
  rows: number;
  worldWidth: number;
  worldHeight: number;
} {
  const len = mapTiles.length;
  if (len === 28 * 28) return { cols: 28, rows: 28, worldWidth: 28 * TILE_SIZE, worldHeight: 28 * TILE_SIZE };
  if (len === 36 * 36) return { cols: 36, rows: 36, worldWidth: 36 * TILE_SIZE, worldHeight: 36 * TILE_SIZE };
  if (len === 44 * 44) return { cols: 44, rows: 44, worldWidth: 44 * TILE_SIZE, worldHeight: 44 * TILE_SIZE };

  const sq = Math.round(Math.sqrt(len));
  if (sq * sq === len && len > 0) {
    return { cols: sq, rows: sq, worldWidth: sq * TILE_SIZE, worldHeight: sq * TILE_SIZE };
  }

  return { cols: MAP_COLS, rows: MAP_ROWS, worldWidth: WORLD_WIDTH, worldHeight: WORLD_HEIGHT };
}

/**
 * Checks if a grid coordinate is walkable
 */
export function isTileWalkable(col: number, row: number, mapTiles: MapTile[]): boolean {
  const { cols, rows } = getMapDimensions(mapTiles);
  if (col < 0 || col >= cols || row < 0 || row >= rows) {
    return false;
  }
  const tile = mapTiles[row * cols + col];
  return tile ? !tile.blocked : false;
}

/**
 * Checks if a circular area around (cx, cy) with radius and safety margin is completely free of walls
 */
export function isCircleWalkable(
  cx: number,
  cy: number,
  radius: number,
  mapTiles: MapTile[],
  margin: number = 3
): boolean {
  const { cols, rows, worldWidth, worldHeight } = getMapDimensions(mapTiles);
  const checkR = radius + margin;
  if (cx - checkR < 0 || cx + checkR > worldWidth || cy - checkR < 0 || cy + checkR > worldHeight) {
    return false;
  }

  const minCol = Math.max(0, Math.floor((cx - checkR) / TILE_SIZE));
  const maxCol = Math.min(cols - 1, Math.floor((cx + checkR) / TILE_SIZE));
  const minRow = Math.max(0, Math.floor((cy - checkR) / TILE_SIZE));
  const maxRow = Math.min(rows - 1, Math.floor((cy + checkR) / TILE_SIZE));

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      if (!isTileWalkable(c, r, mapTiles)) {
        const tileLeft = c * TILE_SIZE;
        const tileRight = tileLeft + TILE_SIZE;
        const tileTop = r * TILE_SIZE;
        const tileBottom = tileTop + TILE_SIZE;

        const closestX = Math.max(tileLeft, Math.min(cx, tileRight));
        const closestY = Math.max(tileTop, Math.min(cy, tileBottom));

        const dx = cx - closestX;
        const dy = cy - closestY;
        if (dx * dx + dy * dy < checkR * checkR) {
          return false;
        }
      }
    }
  }

  return true;
}

/**
 * Wall Repulsion / Separation:
 * Smoothly pushes entity outward if it comes within (radius + margin) of any wall block,
 * preventing units from sticking or getting glued to walls!
 */
export function resolveWallRepulsion(
  x: number,
  y: number,
  radius: number,
  mapTiles: MapTile[],
  margin: number = 5
): { x: number; y: number } {
  let pushX = 0;
  let pushY = 0;
  const checkR = radius + margin;

  const { cols, rows } = getMapDimensions(mapTiles);
  const minCol = Math.max(0, Math.floor((x - checkR) / TILE_SIZE));
  const maxCol = Math.min(cols - 1, Math.floor((x + checkR) / TILE_SIZE));
  const minRow = Math.max(0, Math.floor((y - checkR) / TILE_SIZE));
  const maxRow = Math.min(rows - 1, Math.floor((y + checkR) / TILE_SIZE));

  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      if (!isTileWalkable(c, r, mapTiles)) {
        const tileLeft = c * TILE_SIZE;
        const tileRight = tileLeft + TILE_SIZE;
        const tileTop = r * TILE_SIZE;
        const tileBottom = tileTop + TILE_SIZE;

        const closestX = Math.max(tileLeft, Math.min(x, tileRight));
        const closestY = Math.max(tileTop, Math.min(y, tileBottom));

        const dx = x - closestX;
        const dy = y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < checkR * checkR) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.001) {
            const overlap = checkR - dist;
            pushX += (dx / dist) * overlap * 0.75;
            pushY += (dy / dist) * overlap * 0.75;
          } else {
            const tileCenterX = tileLeft + TILE_SIZE / 2;
            const tileCenterY = tileTop + TILE_SIZE / 2;
            const outX = x - tileCenterX;
            const outY = y - tileCenterY;
            const outDist = Math.hypot(outX, outY) || 1;
            pushX += (outX / outDist) * checkR;
            pushY += (outY / outDist) * checkR;
          }
        }
      }
    }
  }

  return { x: x + pushX, y: y + pushY };
}

/**
 * Raycast Line-of-Sight check on grid (fast tile-based)
 * Returns true if direct straight line has NO blocked wall tiles
 */
export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  mapTiles: MapTile[]
): boolean {
  let c1 = Math.floor(x1 / TILE_SIZE);
  let r1 = Math.floor(y1 / TILE_SIZE);
  const c2 = Math.floor(x2 / TILE_SIZE);
  const r2 = Math.floor(y2 / TILE_SIZE);

  const dc = Math.abs(c2 - c1);
  const dr = Math.abs(r2 - r1);
  const sc = c1 < c2 ? 1 : -1;
  const sr = r1 < r2 ? 1 : -1;
  let err = dc - dr;

  // Maximum steps to avoid infinite loops
  let steps = 0;
  const maxSteps = dc + dr + 2;

  while (steps++ < maxSteps) {
    if (!isTileWalkable(c1, r1, mapTiles)) {
      return false;
    }
    if (c1 === c2 && r1 === r2) {
      break;
    }
    const e2 = 2 * err;
    if (e2 > -dr) {
      err -= dr;
      c1 += sc;
    }
    if (e2 < dc) {
      err += dc;
      r1 += sr;
    }
  }

  return true;
}

/**
 * Checks if a unit with body radius can travel along a straight path from (x1, y1) to (x2, y2)
 * without clipping wall corners or obstacles.
 */
export function hasClearPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  radius: number,
  mapTiles: MapTile[]
): boolean {
  if (!isCircleWalkable(x1, y1, radius, mapTiles, 2)) return false;
  if (!isCircleWalkable(x2, y2, radius, mapTiles, 2)) return false;

  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist < 2) return true;

  // Step at most 14px to guarantee no corner penetration
  const stepDist = Math.max(8, Math.min(14, TILE_SIZE * 0.4));
  const steps = Math.ceil(dist / stepDist);
  const dx = (x2 - x1) / steps;
  const dy = (y2 - y1) / steps;

  for (let i = 1; i < steps; i++) {
    const px = x1 + dx * i;
    const py = y1 + dy * i;
    if (!isCircleWalkable(px, py, radius, mapTiles, 2)) {
      return false;
    }
  }

  return true;
}

/**
 * Ensures a target destination coordinate is placed in walkable open space
 */
export function getWalkableTarget(
  targetX: number,
  targetY: number,
  radius: number,
  mapTiles: MapTile[]
): { x: number; y: number } {
  if (isCircleWalkable(targetX, targetY, radius, mapTiles, 2)) {
    return { x: targetX, y: targetY };
  }

  const col = Math.floor(targetX / TILE_SIZE);
  const row = Math.floor(targetY / TILE_SIZE);
  const nearest = findNearestWalkableTile(col, row, mapTiles);
  if (nearest) {
    const cx = nearest.col * TILE_SIZE + TILE_SIZE / 2;
    const cy = nearest.row * TILE_SIZE + TILE_SIZE / 2;
    const repulsed = resolveWallRepulsion(cx, cy, radius, mapTiles, 3);
    return { x: repulsed.x, y: repulsed.y };
  }

  return { x: targetX, y: targetY };
}

/**
 * Finds the closest walkable neighbor tile if the target tile itself is blocked
 */
export function findNearestWalkableTile(
  targetCol: number,
  targetRow: number,
  mapTiles: MapTile[]
): GridCoord | null {
  if (isTileWalkable(targetCol, targetRow, mapTiles)) {
    return { col: targetCol, row: targetRow };
  }

  // Search expanding rings
  for (let radius = 1; radius <= 4; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dc) === radius || Math.abs(dr) === radius) {
          const c = targetCol + dc;
          const r = targetRow + dr;
          if (isTileWalkable(c, r, mapTiles)) {
            return { col: c, row: r };
          }
        }
      }
    }
  }
  return null;
}

/**
 * A* Pathfinding algorithm on the map grid
 * Returns array of waypoints in world coordinates contouring around obstacles
 */
export function findAStarPath(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  mapTiles: MapTile[],
  unitRadius: number = 8
): { x: number; y: number }[] {
  // If direct line has clearance, head straight to target
  if (hasClearPath(startX, startY, targetX, targetY, unitRadius, mapTiles)) {
    return [{ x: targetX, y: targetY }];
  }

  const startCol = Math.floor(startX / TILE_SIZE);
  const startRow = Math.floor(startY / TILE_SIZE);

  let goalCol = Math.floor(targetX / TILE_SIZE);
  let goalRow = Math.floor(targetY / TILE_SIZE);

  if (!isTileWalkable(goalCol, goalRow, mapTiles)) {
    const alt = findNearestWalkableTile(goalCol, goalRow, mapTiles);
    if (alt) {
      goalCol = alt.col;
      goalRow = alt.row;
    } else {
      return [{ x: targetX, y: targetY }];
    }
  }

  if (startCol === goalCol && startRow === goalRow) {
    return [{ x: targetX, y: targetY }];
  }

  const { cols, rows } = getMapDimensions(mapTiles);
  const openSet: PathNode[] = [];
  const closedSet = new Uint8Array(cols * rows);
  const gScores = new Float32Array(cols * rows).fill(Infinity);

  const startIndex = startRow * cols + startCol;
  gScores[startIndex] = 0;

  const startH = Math.hypot(goalCol - startCol, goalRow - startRow);
  openSet.push({
    col: startCol,
    row: startRow,
    g: 0,
    h: startH,
    f: startH,
    parent: null,
  });

  let iterations = 0;
  const maxIterations = 800; // Cap to ensure high performance

  while (openSet.length > 0 && iterations++ < maxIterations) {
    // Find node with lowest f
    let bestIdx = 0;
    for (let i = 1; i < openSet.length; i++) {
      if (openSet[i].f < openSet[bestIdx].f) {
        bestIdx = i;
      }
    }

    const current = openSet.splice(bestIdx, 1)[0];
    const currentIndex = current.row * cols + current.col;
    closedSet[currentIndex] = 1;

    // Check goal reached
    if (current.col === goalCol && current.row === goalRow) {
      const waypoints: { x: number; y: number }[] = [];
      let curr: PathNode | null = current;

      while (curr && curr.parent) {
        const cx = curr.col * TILE_SIZE + TILE_SIZE / 2;
        const cy = curr.row * TILE_SIZE + TILE_SIZE / 2;
        // Apply wall repulsion so waypoints don't hug solid wall corners
        const repulsed = resolveWallRepulsion(cx, cy, unitRadius, mapTiles, 4);
        waypoints.unshift({ x: repulsed.x, y: repulsed.y });
        curr = curr.parent;
      }

      // Append final exact target coordinate
      waypoints.push({ x: targetX, y: targetY });

      // Path smoothing with clearance checking
      return smoothWaypoints(startX, startY, waypoints, unitRadius, mapTiles);
    }

    // Expand neighbors
    for (let oi = 0; oi < NEIGHBOR_OFFSETS.length; oi++) {
      const offset = NEIGHBOR_OFFSETS[oi];
      const nCol = current.col + offset.dc;
      const nRow = current.row + offset.dr;

      if (!isTileWalkable(nCol, nRow, mapTiles)) {
        continue;
      }

      // For diagonal moves, prevent squeezing through touching diagonal walls
      if (offset.dc !== 0 && offset.dr !== 0) {
        if (
          !isTileWalkable(current.col + offset.dc, current.row, mapTiles) ||
          !isTileWalkable(current.col, current.row + offset.dr, mapTiles)
        ) {
          continue;
        }
      }

      const nIndex = nRow * cols + nCol;
      if (closedSet[nIndex]) {
        continue;
      }

      const tentativeG = current.g + offset.cost;

      if (tentativeG < gScores[nIndex]) {
        gScores[nIndex] = tentativeG;
        const h = Math.hypot(goalCol - nCol, goalRow - nRow);
        const node: PathNode = {
          col: nCol,
          row: nRow,
          g: tentativeG,
          h,
          f: tentativeG + h,
          parent: current,
        };

        const existingIdx = openSet.findIndex(
          (o) => o.col === nCol && o.row === nRow
        );
        if (existingIdx >= 0) {
          openSet[existingIdx] = node;
        } else {
          openSet.push(node);
        }
      }
    }
  }

  // Fallback: direct vector if path not found
  return [{ x: targetX, y: targetY }];
}

/**
 * Prunes intermediate waypoints if direct clear line of sight exists for the unit's body
 */
function smoothWaypoints(
  startX: number,
  startY: number,
  waypoints: { x: number; y: number }[],
  unitRadius: number,
  mapTiles: MapTile[]
): { x: number; y: number }[] {
  if (waypoints.length <= 1) return waypoints;

  const smoothed: { x: number; y: number }[] = [];
  let currentX = startX;
  let currentY = startY;
  let i = 0;

  while (i < waypoints.length) {
    let furthest = i;
    for (let j = waypoints.length - 1; j > i; j--) {
      if (hasClearPath(currentX, currentY, waypoints[j].x, waypoints[j].y, unitRadius, mapTiles)) {
        furthest = j;
        break;
      }
    }

    smoothed.push(waypoints[furthest]);
    currentX = waypoints[furthest].x;
    currentY = waypoints[furthest].y;
    i = furthest + 1;
  }

  return smoothed.length > 0 ? smoothed : waypoints;
}

/**
 * Tangential Wall-Contouring Steering:
 * When moving towards targetAngle with distance step, if direct step is blocked,
 * sweeps angles (+-25, +-45, +-70, +-90, +-120) to contour smoothly around wall corners
 */
export function calculateContourStep(
  x: number,
  y: number,
  targetAngle: number,
  step: number,
  radius: number,
  mapTiles: MapTile[]
): { x: number; y: number; moved: boolean; angle: number } {
  for (let i = 0; i < CONTOUR_TEST_ANGLES.length; i++) {
    const angleOffset = CONTOUR_TEST_ANGLES[i];
    const angle = targetAngle + angleOffset;
    const nx = x + Math.cos(angle) * step;
    const ny = y + Math.sin(angle) * step;

    // Check circular clearance including safety buffer
    if (isCircleWalkable(nx, ny, radius, mapTiles, 3)) {
      // Apply smooth wall repulsion so units never stick to wall edges
      const repulsed = resolveWallRepulsion(nx, ny, radius, mapTiles, 4);
      return { x: repulsed.x, y: repulsed.y, moved: true, angle };
    }
  }

  // If directly blocked on all sweep angles, push outward away from nearby walls
  const repulsed = resolveWallRepulsion(x, y, radius, mapTiles, 5);
  if (repulsed.x !== x || repulsed.y !== y) {
    return { x: repulsed.x, y: repulsed.y, moved: true, angle: targetAngle };
  }

  return { x, y, moved: false, angle: targetAngle };
}

/**
 * Dynamic Unit Movement & Obstacle Avoidance Script:
 * Integrates A* navigation grid with real-time trajectory recalculation
 * and dynamic obstacle contouring around walls.
 */
export function navigateUnitWithAvoidance(
  unit: AntEntity,
  target: Vector2D,
  stepDistance: number,
  dt: number,
  mapTiles: MapTile[],
  arrivalRadius: number = 8
): { arrived: boolean; moved: boolean } {
  const distToFinal = Math.hypot(target.x - unit.x, target.y - unit.y);
  if (distToFinal <= arrivalRadius) {
    unit.pathWaypoints = undefined;
    unit.pathIndex = 0;
    return { arrived: true, moved: false };
  }

  // Periodic recalculation timer or initial path setup
  unit.pathTimer = (unit.pathTimer || 0) + dt;
  const needsInitialPath = !unit.pathWaypoints || unit.pathWaypoints.length === 0;
  const needsPeriodicRecalc = unit.pathTimer >= 0.75;

  if (needsInitialPath || needsPeriodicRecalc) {
    unit.pathTimer = 0;

    // Check direct line with body clearance first
    if (hasClearPath(unit.x, unit.y, target.x, target.y, unit.radius, mapTiles)) {
      unit.pathWaypoints = [{ x: target.x, y: target.y }];
      unit.pathIndex = 0;
    } else {
      // Find full A* path contouring around obstacles
      unit.pathWaypoints = findAStarPath(unit.x, unit.y, target.x, target.y, mapTiles, unit.radius);
      unit.pathIndex = 0;
    }
  }

  if (!unit.pathWaypoints || unit.pathWaypoints.length === 0) {
    unit.pathWaypoints = [{ x: target.x, y: target.y }];
    unit.pathIndex = 0;
  }

  let currentIndex = unit.pathIndex || 0;
  if (currentIndex >= unit.pathWaypoints.length) {
    unit.pathWaypoints = undefined;
    unit.pathIndex = 0;
    return { arrived: true, moved: false };
  }

  let currentWp = unit.pathWaypoints[currentIndex];
  let distToWp = Math.hypot(currentWp.x - unit.x, currentWp.y - unit.y);

  // If close to intermediate waypoint, advance to next
  const wpReachDist = Math.max(14, unit.radius + 4);
  let advancedWaypoint = false;
  while (distToWp < wpReachDist && currentIndex < unit.pathWaypoints.length - 1) {
    currentIndex++;
    unit.pathIndex = currentIndex;
    currentWp = unit.pathWaypoints[currentIndex];
    distToWp = Math.hypot(currentWp.x - unit.x, currentWp.y - unit.y);
    advancedWaypoint = true;
  }

  // Look-ahead shortcut: only check on waypoint transitions or periodic ticks (avoids 60Hz raycast spam per ant)
  if (
    currentIndex < unit.pathWaypoints.length - 1 &&
    (advancedWaypoint || needsInitialPath || needsPeriodicRecalc)
  ) {
    for (let nextIdx = unit.pathWaypoints.length - 1; nextIdx > currentIndex; nextIdx--) {
      const nextWp = unit.pathWaypoints[nextIdx];
      if (hasClearPath(unit.x, unit.y, nextWp.x, nextWp.y, unit.radius, mapTiles)) {
        currentIndex = nextIdx;
        unit.pathIndex = currentIndex;
        currentWp = nextWp;
        distToWp = Math.hypot(currentWp.x - unit.x, currentWp.y - unit.y);
        break;
      }
    }
  }

  // If next waypoint is blocked by a wall, recalculate immediately!
  const wpCol = Math.floor(currentWp.x / TILE_SIZE);
  const wpRow = Math.floor(currentWp.y / TILE_SIZE);
  if (!isTileWalkable(wpCol, wpRow, mapTiles)) {
    unit.pathWaypoints = findAStarPath(unit.x, unit.y, target.x, target.y, mapTiles, unit.radius);
    unit.pathIndex = 0;
    currentWp = unit.pathWaypoints[0] || target;
  }

  // Calculate target angle to current waypoint
  const angle = Math.atan2(currentWp.y - unit.y, currentWp.x - unit.x);
  unit.angle = angle;

  // Dynamic obstacle contouring step
  const contour = calculateContourStep(
    unit.x,
    unit.y,
    angle,
    stepDistance,
    unit.radius,
    mapTiles
  );

  if (contour.moved) {
    unit.x = contour.x;
    unit.y = contour.y;
    unit.angle = contour.angle;
    return { arrived: false, moved: true };
  } else {
    // If blocked, force A* recalculation next frame
    unit.pathTimer = 999;
    return { arrived: false, moved: false };
  }
}
