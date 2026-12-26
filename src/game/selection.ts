/**
 * Ant Colony — Deterministic 3D Screen-Space Unit Picking & Marquee Box Selection
 * Eliminates 3D perspective parallax misses, building click stealing, and empty-drag selection wipes.
 */

import { AntCaste, AntEntity } from './types';

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export type WorldToScreenProjector = (
  wx: number,
  wy: number,
  heightY: number
) => ProjectedPoint;

/**
 * Visual center height above ground plane (Y=0) for each ant caste in ThreeWorldRenderer.
 */
export function getAntVisualHeight(caste: AntCaste): number {
  switch (caste) {
    case 'queen':
      return 20;
    case 'titan':
      return 18;
    case 'soldier':
    case 'spitter':
      return 11;
    case 'worker':
    case 'temp_guard':
    default:
      return 9;
  }
}

/**
 * Minimum generous screen-space hit radius (in CSS pixels) so clicking moving units feels crisp & reliable.
 */
export function getAntMinScreenHitRadius(caste: AntCaste): number {
  switch (caste) {
    case 'queen':
      return 30;
    case 'titan':
      return 26;
    case 'soldier':
    case 'spitter':
      return 22;
    case 'worker':
    case 'temp_guard':
    default:
      return 20;
  }
}

/**
 * Shortest distance from point (px, py) to line segment (ax, ay)-(bx, by).
 */
export function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return Math.hypot(px - cx, py - cy);
}

/**
 * Distance from circle center (cx, cy) to axis-aligned rectangle [minX..maxX, minY..maxY].
 * Returns 0 when inside the rectangle.
 */
export function pointToRectDistance(
  cx: number,
  cy: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): number {
  const clampedX = Math.max(minX, Math.min(maxX, cx));
  const clampedY = Math.max(minY, Math.min(maxY, cy));
  return Math.hypot(cx - clampedX, cy - clampedY);
}

/**
 * Picks the single best alive player-controlled ant under screen CSS coordinates (screenX, screenY).
 * Projects both the ant's ground ring (Y=0) and 3D body center (Y=visualHeight) to form a
 * vertical screen-space capsule so angled 3D perspective never causes click misses.
 */
export function pickUnitAtScreen(
  ants: AntEntity[],
  screenX: number,
  screenY: number,
  cameraZoom: number,
  project: WorldToScreenProjector,
  isSelectable: (ant: AntEntity) => boolean,
  extraScreenPadding: number = 0
): AntEntity | null {
  let bestAnt: AntEntity | null = null;
  let bestScore = Infinity;
  let bestFrontY = -Infinity;

  for (const ant of ants) {
    if (ant.hp <= 0 || !isSelectable(ant)) continue;

    const basePt = project(ant.x, ant.y, 0);
    const bodyPt = project(ant.x, ant.y, getAntVisualHeight(ant.caste));
    if (!basePt.visible && !bodyPt.visible) continue;

    const ax = basePt.visible ? basePt.x : bodyPt.x;
    const ay = basePt.visible ? basePt.y : bodyPt.y;
    const bx = bodyPt.visible ? bodyPt.x : basePt.x;
    const by = bodyPt.visible ? bodyPt.y : basePt.y;

    const hitRadius =
      Math.max(getAntMinScreenHitRadius(ant.caste), ant.radius * cameraZoom * 1.45) +
      extraScreenPadding;

    const distPx = pointToSegmentDistance(screenX, screenY, ax, ay, bx, by);
    if (distPx > hitRadius) continue;

    // Normalized score lets smaller units next to a Queen be picked accurately when aimed at directly
    const normalizedScore = distPx / hitRadius;
    const frontY = Math.max(ay, by);

    if (
      normalizedScore < bestScore - 0.08 ||
      (Math.abs(normalizedScore - bestScore) <= 0.08 && frontY > bestFrontY)
    ) {
      bestScore = normalizedScore;
      bestFrontY = frontY;
      bestAnt = ant;
    }
  }

  return bestAnt;
}

/**
 * Returns all alive player-controlled ants intersecting a screen-space selection box
 * using circle-vs-rect intersection on the ant's projected 3D body center and ground anchor.
 */
export function getUnitsInScreenBox(
  ants: AntEntity[],
  startScreenX: number,
  startScreenY: number,
  endScreenX: number,
  endScreenY: number,
  cameraZoom: number,
  project: WorldToScreenProjector,
  isSelectable: (ant: AntEntity) => boolean
): AntEntity[] {
  const minX = Math.min(startScreenX, endScreenX);
  const maxX = Math.max(startScreenX, endScreenX);
  const minY = Math.min(startScreenY, endScreenY);
  const maxY = Math.max(startScreenY, endScreenY);

  const hits: AntEntity[] = [];

  for (const ant of ants) {
    if (ant.hp <= 0 || !isSelectable(ant)) continue;

    const bodyPt = project(ant.x, ant.y, getAntVisualHeight(ant.caste) * 0.65);
    const basePt = project(ant.x, ant.y, 0);
    if (!bodyPt.visible && !basePt.visible) continue;

    const visualRadius = Math.max(10, ant.radius * cameraZoom * 0.95);
    const dBody = bodyPt.visible
      ? pointToRectDistance(bodyPt.x, bodyPt.y, minX, minY, maxX, maxY)
      : Infinity;
    const dBase = basePt.visible
      ? pointToRectDistance(basePt.x, basePt.y, minX, minY, maxX, maxY)
      : Infinity;

    if (Math.min(dBody, dBase) <= visualRadius) {
      hits.push(ant);
    }
  }

  return hits;
}
