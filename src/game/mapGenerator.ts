/**
 * Ant Colony - Organic Border Cavern Map Generator
 * Guarantees:
 * 1. Minimum 7 solid wall blocks from every map border (distToEdge < 7 is always solid).
 * 2. Non-linear organic peninsulas & coves extending >= 7 blocks inward (never straight lines).
 * 3. Zero floating islands: every solid block is 4-connected to the outer map border.
 * 4. Single continuous open central cavern: zero trapped empty pockets inside the walls.
 * 5. Guaranteed open central clearing (centerMin..centerMax) with no mucus and no walls.
 */

import { MapTile } from './types';

export const MIN_BORDER_WALL_DEPTH = 7;

export interface MapGenerationParams {
  cols: number;
  rows: number;
  tileSize: number;
  centerMinCol: number;
  centerMaxCol: number;
  centerMinRow: number;
  centerMaxRow: number;
  seed?: number;
}

function createRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an organic, contiguous-border subterranean map with ZERO floating islands
 * and at least MIN_BORDER_WALL_DEPTH (7) solid blocks from every edge.
 */
export function generateOrganicBorderMap(params: MapGenerationParams): MapTile[] {
  const {
    cols,
    rows,
    tileSize,
    centerMinCol,
    centerMaxCol,
    centerMinRow,
    centerMaxRow,
  } = params;

  const seed = params.seed ?? Math.floor(Math.random() * 0xffffffff);
  const rand = createRng(seed);

  const midCol = Math.floor(cols / 2);
  const midRow = Math.floor(rows / 2);

  // Max organic inward extension beyond the 7-block guaranteed border
  const availableBand = Math.max(
    1,
    Math.min(
      centerMinCol - MIN_BORDER_WALL_DEPTH,
      cols - 1 - centerMaxCol - MIN_BORDER_WALL_DEPTH,
      centerMinRow - MIN_BORDER_WALL_DEPTH,
      rows - 1 - centerMaxRow - MIN_BORDER_WALL_DEPTH
    )
  );

  // Randomize multi-octave harmonic phases for each of the 4 sides + angular radial wobble
  const sidePhases = [0, 1, 2, 3].map(() => ({
    p1: rand() * Math.PI * 2,
    p2: rand() * Math.PI * 2,
    p3: rand() * Math.PI * 2,
    f1: 0.22 + rand() * 0.14,
    f2: 0.45 + rand() * 0.22,
    f3: 0.85 + rand() * 0.35,
  }));
  const cornerPhases = [rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2];

  // Start with boolean grid: true = solid wall, false = open cavern
  const solid: boolean[] = new Array(cols * rows).fill(false);
  const idx = (c: number, r: number) => r * cols + c;

  // Helper: evaluate organic wave in [0, 1] for a coordinate along a side
  const wave01 = (pos: number, sIdx: number) => {
    const sp = sidePhases[sIdx];
    const v =
      Math.sin(pos * sp.f1 + sp.p1) * 0.5 +
      Math.sin(pos * sp.f2 + sp.p2) * 0.32 +
      Math.cos(pos * sp.f3 + sp.p3) * 0.18;
    return Math.max(0, Math.min(1, (v + 1) * 0.5));
  };

  // Extra depth cap: allow generous non-linear promontories that stay clear of the center box
  const extraSpan = Math.max(2, Math.min(availableBand + 2, Math.floor(cols * 0.14)));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const inCenterRect =
        c >= centerMinCol && c <= centerMaxCol && r >= centerMinRow && r <= centerMaxRow;
      const distToEdge = Math.min(c, r, cols - 1 - c, rows - 1 - r);

      // 1. Strict minimum 7-block solid border (0..6 inclusive = 7 blocks)
      if (distToEdge < MIN_BORDER_WALL_DEPTH) {
        solid[idx(c, r)] = true;
        continue;
      }

      // 2. Guaranteed central empty clearing (never blocked)
      if (inCenterRect) {
        solid[idx(c, r)] = false;
        continue;
      }

      // 3. Non-linear organic depth from each of the 4 sides + rounded organic corners
      const topDepth = MIN_BORDER_WALL_DEPTH + Math.round(wave01(c, 0) * extraSpan);
      const bottomDepth = MIN_BORDER_WALL_DEPTH + Math.round(wave01(c, 1) * extraSpan);
      const leftDepth = MIN_BORDER_WALL_DEPTH + Math.round(wave01(r, 2) * extraSpan);
      const rightDepth = MIN_BORDER_WALL_DEPTH + Math.round(wave01(r, 3) * extraSpan);

      const inTop = r < topDepth;
      const inBottom = rows - 1 - r < bottomDepth;
      const inLeft = c < leftDepth;
      const inRight = cols - 1 - c < rightDepth;

      // Smooth organic corner bulges so corners are natural curved caves instead of 90-degree boxes
      const normX = (c - midCol) / Math.max(1, midCol - MIN_BORDER_WALL_DEPTH);
      const normY = (r - midRow) / Math.max(1, midRow - MIN_BORDER_WALL_DEPTH);
      const angle = Math.atan2(normY, normX);
      const radialDist = Math.hypot(normX, normY);
      const angularBump =
        0.11 * Math.sin(angle * 3 + cornerPhases[0]) +
        0.08 * Math.cos(angle * 5 + cornerPhases[1]) +
        0.05 * Math.sin(angle * 7 + cornerPhases[2]);
      const inCornerBulge = radialDist > 0.96 + angularBump;

      solid[idx(c, r)] = inTop || inBottom || inLeft || inRight || inCornerBulge;
    }
  }

  // 4. Organic cellular growth pass: sprout natural rocky protrusions ONLY attached to existing solid walls
  //    (keeps walls jagged/non-linear while never creating disconnected islands)
  const growthPasses = Math.max(1, Math.min(3, Math.floor(cols / 16)));
  for (let pass = 0; pass < growthPasses; pass++) {
    const nextSolid = solid.slice();
    for (let r = MIN_BORDER_WALL_DEPTH; r < rows - MIN_BORDER_WALL_DEPTH; r++) {
      for (let c = MIN_BORDER_WALL_DEPTH; c < cols - MIN_BORDER_WALL_DEPTH; c++) {
        if (solid[idx(c, r)]) continue;
        // Keep central empty clearing + 1-tile safety ring around it untouched on small maps
        const inCenterRect =
          c >= centerMinCol && c <= centerMaxCol && r >= centerMinRow && r <= centerMaxRow;
        if (inCenterRect) continue;

        let cardinalNeighbors = 0;
        if (solid[idx(c - 1, r)]) cardinalNeighbors++;
        if (solid[idx(c + 1, r)]) cardinalNeighbors++;
        if (solid[idx(c, r - 1)]) cardinalNeighbors++;
        if (solid[idx(c, r + 1)]) cardinalNeighbors++;

        // Only attach to existing wall (cardinalNeighbors >= 1) with probabilistic organic jaggedness
        if (cardinalNeighbors >= 3) {
          nextSolid[idx(c, r)] = true;
        } else if (cardinalNeighbors === 2 && rand() < 0.48) {
          nextSolid[idx(c, r)] = true;
        } else if (cardinalNeighbors === 1 && rand() < 0.14) {
          nextSolid[idx(c, r)] = true;
        }
      }
    }
    for (let i = 0; i < solid.length; i++) solid[i] = nextSolid[i];
  }

  // 5. Enforce center clearing & minimum 7-block border invariants before topology cleanup
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const distToEdge = Math.min(c, r, cols - 1 - c, rows - 1 - r);
      if (distToEdge < MIN_BORDER_WALL_DEPTH) {
        solid[idx(c, r)] = true;
      } else if (c >= centerMinCol && c <= centerMaxCol && r >= centerMinRow && r <= centerMaxRow) {
        solid[idx(c, r)] = false;
      }
    }
  }

  // 6. TOPOLOGY PASS A (ZERO ISLANDS):
  //    4-connected BFS from outer border (distToEdge === 0) across all solid tiles.
  //    Any solid tile NOT reached from the border is a detached island -> clear it!
  const wallVisited = new Uint8Array(cols * rows);
  const queueC = new Int16Array(cols * rows);
  const queueR = new Int16Array(cols * rows);
  let qHead = 0;
  let qTail = 0;

  const enqueueWall = (c: number, r: number) => {
    const i = idx(c, r);
    if (!wallVisited[i] && solid[i]) {
      wallVisited[i] = 1;
      queueC[qTail] = c;
      queueR[qTail] = r;
      qTail++;
    }
  };

  for (let c = 0; c < cols; c++) {
    enqueueWall(c, 0);
    enqueueWall(c, rows - 1);
  }
  for (let r = 1; r < rows - 1; r++) {
    enqueueWall(0, r);
    enqueueWall(cols - 1, r);
  }

  while (qHead < qTail) {
    const cc = queueC[qHead];
    const cr = queueR[qHead];
    qHead++;
    if (cc > 0) enqueueWall(cc - 1, cr);
    if (cc < cols - 1) enqueueWall(cc + 1, cr);
    if (cr > 0) enqueueWall(cc, cr - 1);
    if (cr < rows - 1) enqueueWall(cc, cr + 1);
  }

  for (let i = 0; i < solid.length; i++) {
    if (solid[i] && !wallVisited[i]) {
      solid[i] = false;
    }
  }

  // 7. TOPOLOGY PASS B (SINGLE CONTIGUOUS OPEN CAVERN):
  //    4-connected BFS from map center across all open tiles.
  //    Any isolated open pocket trapped inside the wall mass is filled as solid wall.
  const openVisited = new Uint8Array(cols * rows);
  qHead = 0;
  qTail = 0;

  const enqueueOpen = (c: number, r: number) => {
    const i = idx(c, r);
    if (!openVisited[i] && !solid[i]) {
      openVisited[i] = 1;
      queueC[qTail] = c;
      queueR[qTail] = r;
      qTail++;
    }
  };

  enqueueOpen(midCol, midRow);
  while (qHead < qTail) {
    const cc = queueC[qHead];
    const cr = queueR[qHead];
    qHead++;
    if (cc > 0) enqueueOpen(cc - 1, cr);
    if (cc < cols - 1) enqueueOpen(cc + 1, cr);
    if (cr > 0) enqueueOpen(cc, cr - 1);
    if (cr < rows - 1) enqueueOpen(cc, cr + 1);
  }

  for (let i = 0; i < solid.length; i++) {
    if (!solid[i] && !openVisited[i]) {
      solid[i] = true;
    }
  }

  // 8. Build final MapTile array with layered rock/dirt materials
  const tiles: MapTile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * tileSize;
      const y = r * tileSize;
      const distToEdge = Math.min(c, r, cols - 1 - c, rows - 1 - r);
      const isSolid = solid[idx(c, r)];

      if (!isSolid) {
        tiles.push({
          col: c,
          row: r,
          x,
          y,
          blocked: false,
          hasMucus: false,
          hp: 0,
          maxHp: 0,
          type: 'cleared',
        });
      } else if (distToEdge === 0) {
        // Outermost perimeter ring is indestructible cavern bedrock
        tiles.push({
          col: c,
          row: r,
          x,
          y,
          blocked: true,
          hasMucus: false,
          hp: 9999,
          maxHp: 9999,
          type: 'wall_rock',
        });
      } else {
        // Deeper outer layers have more hard rock, inner diggable walls have rich dirt + scattered rock veins
        const rockChance = distToEdge <= 2 ? 0.6 : distToEdge <= 5 ? 0.34 : 0.22;
        const isRock = rand() < rockChance;
        const maxHp = isRock ? (distToEdge <= 2 ? 120 : 90) : 45;
        tiles.push({
          col: c,
          row: r,
          x,
          y,
          blocked: true,
          hasMucus: false,
          hp: maxHp,
          maxHp,
          type: isRock ? 'wall_rock' : 'wall_dirt',
        });
      }
    }
  }

  return tiles;
}

/**
 * Pure topology verifier: returns the count of floating solid wall islands
 * (solid tiles not 4-connected to the outer border). Always 0 for valid maps.
 */
export function countFloatingWallIslands(tiles: MapTile[], cols: number, rows: number): number {
  const visited = new Uint8Array(cols * rows);
  const queue: number[] = [];
  const getIdx = (c: number, r: number) => r * cols + c;

  const pushIfWall = (c: number, r: number) => {
    const i = getIdx(c, r);
    if (!visited[i] && tiles[i]?.blocked) {
      visited[i] = 1;
      queue.push(i);
    }
  };

  for (let c = 0; c < cols; c++) {
    pushIfWall(c, 0);
    pushIfWall(c, rows - 1);
  }
  for (let r = 1; r < rows - 1; r++) {
    pushIfWall(0, r);
    pushIfWall(cols - 1, r);
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const c = cur % cols;
    const r = Math.floor(cur / cols);
    if (c > 0) pushIfWall(c - 1, r);
    if (c < cols - 1) pushIfWall(c + 1, r);
    if (r > 0) pushIfWall(c, r - 1);
    if (r < rows - 1) pushIfWall(c, r + 1);
  }

  let unattached = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i].blocked && !visited[i]) {
      unattached++;
    }
  }
  return unattached;
}
