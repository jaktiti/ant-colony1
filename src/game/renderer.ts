/**
 * Ant Colony - StarCraft II Arcade Sim
 * High-Craft Subterranean 2D Graphics Renderer
 *
 * Features:
 * - Pre-baked procedural offscreen tile textures (cavern soil, bioluminescent mucus, dirt & rock cliffs)
 * - 3D wall bevels, exposed cliff edges, and ambient occlusion shadows onto cleared floor
 * - Sculpted organic colony buildings with rooted tendrils, 3D shading, bio-cores & production rings
 * - Anatomically articulated ants (6 multi-jointed tripod-gait legs, specular chitin, antennae, mandibles)
 * - Fire Colony volcanic magma fissures, glowing vents & ember halos
 * - 7 distinct predator enemy silhouettes (termite, 8-leg spider, segmented centipede, spitter bug, beetle boss, mantis boss, termite queen)
 * - Faceted sugar crystals, glossy aphid colonies, overturned beetle carcasses
 * - Dynamic projectile comet trails, additive bioluminescent light pools, drifting cavern spores & vignette
 */

import {
  AntEntity,
  BuildingEntity,
  EnemyEntity,
  MapTile,
  Particle,
  Projectile,
  QueenType,
  ResourceNode,
} from './types';

const TILE_SIZE = 60;

export interface AmbientSpore {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  color: string;
}

export interface RenderContextState {
  time: number;
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  viewWidth: number;
  viewHeight: number;
  worldWidth: number;
  worldHeight: number;
  queenType: QueenType;
  selectedBuildingId: string | null;
}

/**
 * Deterministic hash in [0, 1) for stable procedural tile texture details
 */
export function tileHash(a: number, b: number, salt: number = 0): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(salt, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Creates an offscreen canvas safely (returns null in headless Node unit tests)
 */
function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Pre-baked high-detail tile texture atlas (4 variants per surface type)
 * Drawn once at startup for blazing-fast 60 FPS blitting via drawImage()
 */
export class SubterraneanTileAtlas {
  private floorVariants: HTMLCanvasElement[] = [];
  private mucusVariants: HTMLCanvasElement[] = [];
  private dirtWallVariants: HTMLCanvasElement[] = [];
  private rockWallVariants: HTMLCanvasElement[] = [];
  private initialized = false;

  public ensureInitialized() {
    if (this.initialized) return;
    if (typeof document === 'undefined') return;
    this.initialized = true;

    const variantCount = 4;
    for (let v = 0; v < variantCount; v++) {
      const floor = this.bakeFloorTile(v);
      if (floor) this.floorVariants.push(floor);

      const mucus = this.bakeMucusTile(v);
      if (mucus) this.mucusVariants.push(mucus);

      const dirt = this.bakeDirtWallTile(v);
      if (dirt) this.dirtWallVariants.push(dirt);

      const rock = this.bakeRockWallTile(v);
      if (rock) this.rockWallVariants.push(rock);
    }
  }

  public getFloor(col: number, row: number): HTMLCanvasElement | null {
    if (this.floorVariants.length === 0) return null;
    const idx = Math.floor(tileHash(col, row, 11) * this.floorVariants.length);
    return this.floorVariants[idx];
  }

  public getMucus(col: number, row: number): HTMLCanvasElement | null {
    if (this.mucusVariants.length === 0) return null;
    const idx = Math.floor(tileHash(col, row, 23) * this.mucusVariants.length);
    return this.mucusVariants[idx];
  }

  public getDirtWall(col: number, row: number): HTMLCanvasElement | null {
    if (this.dirtWallVariants.length === 0) return null;
    const idx = Math.floor(tileHash(col, row, 37) * this.dirtWallVariants.length);
    return this.dirtWallVariants[idx];
  }

  public getRockWall(col: number, row: number): HTMLCanvasElement | null {
    if (this.rockWallVariants.length === 0) return null;
    const idx = Math.floor(tileHash(col, row, 53) * this.rockWallVariants.length);
    return this.rockWallVariants[idx];
  }

  private bakeFloorTile(variant: number): HTMLCanvasElement | null {
    const c = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Uniform subterranean compacted earth base (seamless across tile boundaries)
    ctx.fillStyle = '#17110c';
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Soft organic soil patches kept softly blended inside the tile (zero hard seams)
    for (let i = 0; i < 6; i++) {
      const px = 10 + tileHash(variant, i, 101) * (TILE_SIZE - 20);
      const py = 10 + tileHash(variant, i, 102) * (TILE_SIZE - 20);
      const r = 6 + tileHash(variant, i, 103) * 10;
      const pg = ctx.createRadialGradient(px, py, 1, px, py, r);
      pg.addColorStop(0, i % 2 === 0 ? 'rgba(46, 32, 20, 0.34)' : 'rgba(9, 6, 4, 0.32)');
      pg.addColorStop(1, 'rgba(23, 17, 12, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine grit, pebbles & quartz flecks
    for (let i = 0; i < 16; i++) {
      const px = 4 + tileHash(variant, i, 201) * (TILE_SIZE - 8);
      const py = 4 + tileHash(variant, i, 202) * (TILE_SIZE - 8);
      const r = 0.8 + tileHash(variant, i, 203) * 1.8;
      const tone = tileHash(variant, i, 204);
      ctx.fillStyle =
        tone > 0.85
          ? 'rgba(168, 134, 96, 0.34)'
          : tone > 0.45
          ? 'rgba(68, 48, 34, 0.5)'
          : 'rgba(11, 7, 5, 0.6)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle hairline dry earth fissure
    ctx.strokeStyle = 'rgba(10, 6, 4, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    const sx = 10 + tileHash(variant, 1, 301) * 16;
    const sy = 10 + tileHash(variant, 2, 302) * 16;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 13, sy + 8);
    ctx.lineTo(sx + 22, sy + 4);
    ctx.stroke();

    return c;
  }

  private bakeMucusTile(variant: number): HTMLCanvasElement | null {
    const c = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Seamless deep bioluminescent creep membrane base
    ctx.fillStyle = '#291136';
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Soft interior glow mound (fades smoothly to #291136 before tile edge)
    const grad = ctx.createRadialGradient(
      TILE_SIZE * 0.48,
      TILE_SIZE * 0.48,
      3,
      TILE_SIZE * 0.5,
      TILE_SIZE * 0.5,
      TILE_SIZE * 0.48
    );
    grad.addColorStop(0, 'rgba(94, 34, 132, 0.48)');
    grad.addColorStop(0.65, 'rgba(62, 24, 86, 0.22)');
    grad.addColorStop(1, 'rgba(41, 17, 54, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Fleshy organic creep lobes softly blended
    for (let i = 0; i < 5; i++) {
      const px = 11 + tileHash(variant, i, 401) * (TILE_SIZE - 22);
      const py = 11 + tileHash(variant, i, 402) * (TILE_SIZE - 22);
      const r = 7 + tileHash(variant, i, 403) * 9;
      const lg = ctx.createRadialGradient(px, py, 1, px, py, r);
      lg.addColorStop(0, i % 2 === 0 ? 'rgba(107, 33, 168, 0.34)' : 'rgba(24, 8, 34, 0.36)');
      lg.addColorStop(1, 'rgba(41, 17, 54, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Organic branching mycelium veins
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.42)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const x0 = 6 + tileHash(variant, 1, 410) * 14;
    const y0 = 10 + tileHash(variant, 2, 411) * 16;
    const mx = 26 + tileHash(variant, 3, 412) * 12;
    const my = 24 + tileHash(variant, 4, 413) * 14;
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my - 6, TILE_SIZE - 8, my + 12);
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx - 8, my + 12, x0 + 8, TILE_SIZE - 6);
    ctx.stroke();

    // Wet specular membrane highlights (gives moist organic creep feel)
    for (let i = 0; i < 4; i++) {
      const px = 8 + tileHash(variant, i, 420) * (TILE_SIZE - 16);
      const py = 8 + tileHash(variant, i, 421) * (TILE_SIZE - 16);
      const r = 1.2 + tileHash(variant, i, 422) * 1.8;
      ctx.fillStyle = 'rgba(233, 213, 255, 0.38)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  }

  private bakeDirtWallTile(variant: number): HTMLCanvasElement | null {
    const c = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Rich sculpted dark ochre/umber earth mound
    const grad = ctx.createLinearGradient(0, 0, TILE_SIZE, TILE_SIZE);
    grad.addColorStop(0, '#3e291b');
    grad.addColorStop(0.5, '#2e1e13');
    grad.addColorStop(1, '#21140c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Layered soil strata blobs
    for (let i = 0; i < 6; i++) {
      const px = tileHash(variant, i, 501) * TILE_SIZE;
      const py = tileHash(variant, i, 502) * TILE_SIZE;
      const rx = 7 + tileHash(variant, i, 503) * 12;
      const ry = 4 + tileHash(variant, i, 504) * 7;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(78, 52, 34, 0.45)' : 'rgba(22, 13, 8, 0.5)';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, tileHash(variant, i, 505) * 0.6 - 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Embedded root tendrils & clay pebbles
    ctx.strokeStyle = 'rgba(120, 82, 50, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const rx = tileHash(variant, 1, 520) * 20 + 6;
    ctx.moveTo(rx, 4);
    ctx.bezierCurveTo(rx + 8, 20, rx - 4, 38, rx + 12, TILE_SIZE - 4);
    ctx.stroke();

    for (let i = 0; i < 7; i++) {
      const px = 6 + tileHash(variant, i, 530) * (TILE_SIZE - 12);
      const py = 6 + tileHash(variant, i, 531) * (TILE_SIZE - 12);
      const r = 1.8 + tileHash(variant, i, 532) * 2.5;
      ctx.fillStyle = i % 3 === 0 ? '#5c3f2b' : '#1b1009';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  }

  private bakeRockWallTile(variant: number): HTMLCanvasElement | null {
    const c = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    if (!c) return null;
    const ctx = c.getContext('2d');
    if (!ctx) return null;

    // Dense volcanic basalt / granite wall
    const grad = ctx.createLinearGradient(0, 0, TILE_SIZE, TILE_SIZE);
    grad.addColorStop(0, '#3a3533');
    grad.addColorStop(0.5, '#292524');
    grad.addColorStop(1, '#191615');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

    // Chiseled polygonal rock facets
    for (let i = 0; i < 4; i++) {
      const cx = 10 + tileHash(variant, i, 601) * (TILE_SIZE - 20);
      const cy = 10 + tileHash(variant, i, 602) * (TILE_SIZE - 20);
      const r = 10 + tileHash(variant, i, 603) * 10;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(87, 83, 78, 0.38)' : 'rgba(18, 16, 15, 0.5)';
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + tileHash(variant, i + k, 604) * 0.5;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Subtle mineral amber / amethyst ore glints embedded in deep rock
    for (let i = 0; i < 3; i++) {
      const px = 10 + tileHash(variant, i, 620) * (TILE_SIZE - 20);
      const py = 10 + tileHash(variant, i, 621) * (TILE_SIZE - 20);
      ctx.fillStyle = i === 0 ? 'rgba(217, 119, 6, 0.35)' : 'rgba(168, 162, 158, 0.32)';
      ctx.beginPath();
      ctx.arc(px, py, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp rock fracture line
    ctx.strokeStyle = 'rgba(12, 10, 9, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8, 16 + variant * 6);
    ctx.lineTo(28, 28 + variant * 2);
    ctx.lineTo(50, 18 + variant * 5);
    ctx.stroke();

    return c;
  }
}

export class HighCraftRenderer {
  private atlas = new SubterraneanTileAtlas();
  private spores: AmbientSpore[] = [];
  private sporesInitialized = false;

  private initSpores() {
    if (this.sporesInitialized) return;
    this.sporesInitialized = true;
    const palette = ['#fcd34d', '#d8b4fe', '#fb923c', '#a7f3d0'];
    for (let i = 0; i < 42; i++) {
      this.spores.push({
        x: tileHash(i, 1, 900),
        y: tileHash(i, 2, 901),
        vx: (tileHash(i, 3, 902) - 0.5) * 0.012,
        vy: -0.004 - tileHash(i, 4, 903) * 0.01,
        size: 1.0 + tileHash(i, 5, 904) * 2.2,
        alpha: 0.16 + tileHash(i, 6, 905) * 0.35,
        phase: tileHash(i, 7, 906) * Math.PI * 2,
        color: palette[i % palette.length],
      });
    }
  }

  /**
   * 1. High-detail Terrain Tiles with Pre-baked Textures, 3D Cliff Edges & Ambient Occlusion Cast Shadows
   */
  public renderTiles(
    ctx: CanvasRenderingContext2D,
    mapTiles: MapTile[],
    getTile: (col: number, row: number) => MapTile | null,
    state: RenderContextState
  ) {
    this.atlas.ensureInitialized();
    const visibleMinX = state.cameraX - TILE_SIZE;
    const visibleMaxX = state.cameraX + state.viewWidth / state.cameraZoom + TILE_SIZE;
    const visibleMinY = state.cameraY - TILE_SIZE;
    const visibleMaxY = state.cameraY + state.viewHeight / state.cameraZoom + TILE_SIZE;

    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.2);

    // Pass 1: Floor & Wall Base Textures
    for (const tile of mapTiles) {
      if (tile.x < visibleMinX || tile.x > visibleMaxX || tile.y < visibleMinY || tile.y > visibleMaxY) {
        continue;
      }

      if (!tile.blocked) {
        if (tile.hasMucus) {
          const tex = this.atlas.getMucus(tile.col, tile.row);
          if (tex) {
            ctx.drawImage(tex, tile.x, tile.y);
          } else {
            ctx.fillStyle = '#2b1238';
            ctx.fillRect(tile.x, tile.y, TILE_SIZE, TILE_SIZE);
          }

          // Subtle animated bioluminescent spore pulse on mucus
          const h = tileHash(tile.col, tile.row, 77);
          if (h > 0.55) {
            const gx = tile.x + 14 + h * 30;
            const gy = tile.y + 14 + tileHash(tile.col, tile.row, 78) * 30;
            const glowAlpha = 0.14 + pulse * 0.16;
            ctx.fillStyle = `rgba(216, 180, 254, ${glowAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx, gy, 2.2 + pulse * 1.1, 0, Math.PI * 2);
            ctx.fill();
          }

          // Soft organic fringe border where mucus meets bare sand
          const nTop = getTile(tile.col, tile.row - 1);
          const nBot = getTile(tile.col, tile.row + 1);
          const nLeft = getTile(tile.col - 1, tile.row);
          const nRight = getTile(tile.col + 1, tile.row);
          ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
          if (nTop && !nTop.blocked && !nTop.hasMucus) ctx.fillRect(tile.x, tile.y, TILE_SIZE, 3);
          if (nBot && !nBot.blocked && !nBot.hasMucus) ctx.fillRect(tile.x, tile.y + TILE_SIZE - 3, TILE_SIZE, 3);
          if (nLeft && !nLeft.blocked && !nLeft.hasMucus) ctx.fillRect(tile.x, tile.y, 3, TILE_SIZE);
          if (nRight && !nRight.blocked && !nRight.hasMucus) ctx.fillRect(tile.x + TILE_SIZE - 3, tile.y, 3, TILE_SIZE);
        } else {
          const tex = this.atlas.getFloor(tile.col, tile.row);
          if (tex) {
            ctx.drawImage(tex, tile.x, tile.y);
          } else {
            ctx.fillStyle = '#18110c';
            ctx.fillRect(tile.x, tile.y, TILE_SIZE, TILE_SIZE);
          }
        }

        // Ambient Occlusion Shadow cast by neighboring elevated walls onto cleared floor!
        const wallNorth = getTile(tile.col, tile.row - 1)?.blocked;
        const wallWest = getTile(tile.col - 1, tile.row)?.blocked;
        const wallSouth = getTile(tile.col, tile.row + 1)?.blocked;
        const wallEast = getTile(tile.col + 1, tile.row)?.blocked;

        if (wallNorth) {
          const g = ctx.createLinearGradient(tile.x, tile.y, tile.x, tile.y + 18);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(tile.x, tile.y, TILE_SIZE, 18);
        }
        if (wallWest) {
          const g = ctx.createLinearGradient(tile.x, tile.y, tile.x + 14, tile.y);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(tile.x, tile.y, 14, TILE_SIZE);
        }
        if (wallSouth) {
          const g = ctx.createLinearGradient(tile.x, tile.y + TILE_SIZE, tile.x, tile.y + TILE_SIZE - 10);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.35)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(tile.x, tile.y + TILE_SIZE - 10, TILE_SIZE, 10);
        }
        if (wallEast) {
          const g = ctx.createLinearGradient(tile.x + TILE_SIZE, tile.y, tile.x + TILE_SIZE - 10, tile.y);
          g.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(tile.x + TILE_SIZE - 10, tile.y, 10, TILE_SIZE);
        }
      } else {
        // Elevated Solid Burrow Wall Block (all walls rendered as sculpted rock blocks)
        const tex = this.atlas.getRockWall(tile.col, tile.row);

        if (tex) {
          ctx.drawImage(tex, tile.x, tile.y);
        } else {
          ctx.fillStyle = '#292524';
          ctx.fillRect(tile.x, tile.y, TILE_SIZE, TILE_SIZE);
        }

        // Exposed 3D Cliff Rim Highlighting where wall borders cleared cavern air
        const openNorth = getTile(tile.col, tile.row - 1)?.blocked === false;
        const openSouth = getTile(tile.col, tile.row + 1)?.blocked === false;
        const openWest = getTile(tile.col - 1, tile.row)?.blocked === false;
        const openEast = getTile(tile.col + 1, tile.row)?.blocked === false;

        if (openNorth) {
          ctx.fillStyle = 'rgba(168, 162, 158, 0.35)';
          ctx.fillRect(tile.x, tile.y, TILE_SIZE, 4);
        }
        if (openWest) {
          ctx.fillStyle = 'rgba(140, 134, 130, 0.25)';
          ctx.fillRect(tile.x, tile.y, 4, TILE_SIZE);
        }
        if (openSouth) {
          // Thick 3D cliff underside face
          ctx.fillStyle = '#141110';
          ctx.fillRect(tile.x, tile.y + TILE_SIZE - 8, TILE_SIZE, 8);
          ctx.fillStyle = 'rgba(120, 113, 108, 0.25)';
          ctx.fillRect(tile.x, tile.y + TILE_SIZE - 9, TILE_SIZE, 2);
        }
        if (openEast) {
          ctx.fillStyle = 'rgba(10, 7, 5, 0.55)';
          ctx.fillRect(tile.x + TILE_SIZE - 5, tile.y, 5, TILE_SIZE);
        }

        // Excavation damage cracks & glowing fracture veins
        if (tile.hp < tile.maxHp) {
          const dmgRatio = 1 - Math.max(0, tile.hp / tile.maxHp);
          ctx.save();
          ctx.strokeStyle = dmgRatio > 0.5 ? '#fbbf24' : '#d97706';
          ctx.lineWidth = 1.6 + dmgRatio * 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tile.x + 12, tile.y + 14);
          ctx.lineTo(tile.x + 28, tile.y + 27);
          ctx.lineTo(tile.x + 48, tile.y + 42);
          if (dmgRatio > 0.35) {
            ctx.moveTo(tile.x + 28, tile.y + 27);
            ctx.lineTo(tile.x + 42, tile.y + 14);
            ctx.moveTo(tile.x + 28, tile.y + 27);
            ctx.lineTo(tile.x + 16, tile.y + 46);
          }
          ctx.stroke();

          // Dark excavated gouge overlay
          ctx.fillStyle = `rgba(0, 0, 0, ${(dmgRatio * 0.35).toFixed(2)})`;
          ctx.fillRect(tile.x + 6, tile.y + 6, TILE_SIZE - 12, TILE_SIZE - 12);
          ctx.restore();
        }
      }
    }
  }

  /**
   * 2. High-Craft Resource Nodes (Faceted Sugar Crystals, Glossy Aphid Colony, Beetle Carcass)
   */
  public renderResources(
    ctx: CanvasRenderingContext2D,
    resources: ResourceNode[],
    state: RenderContextState
  ) {
    for (const res of resources) {
      if (res.amount <= 0) continue;

      ctx.save();
      ctx.translate(res.x, res.y);

      const scaleRatio = 0.65 + 0.35 * Math.min(1, res.amount / Math.max(1, res.maxAmount || 350));
      const shimmer = 0.5 + 0.5 * Math.sin(state.time * 3.2 + res.x * 0.05);

      // Soft ground contact shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(3, 6, res.radius * 1.05 * scaleRatio, res.radius * 0.68 * scaleRatio, 0, 0, Math.PI * 2);
      ctx.fill();

      const rawStyle = res.visualStyle || 'sugar';
      const style =
        rawStyle === 'honeycomb_mound' || rawStyle === 'sweet_bulb'
          ? 'sugar'
          : rawStyle === 'amber_mushrooms' || rawStyle === 'violet_fungus'
            ? 'aphid'
            : rawStyle === 'nectar_flower' || rawStyle === 'berry_bush'
              ? 'seed'
              : rawStyle;

      if (style === 'sugar') {
        // Bioluminescent icy-blue crystalline sugar cluster
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, res.radius * 1.7);
        glow.addColorStop(0, `rgba(56, 189, 248, ${(0.28 + shimmer * 0.14).toFixed(2)})`);
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, res.radius * 1.7, 0, Math.PI * 2);
        ctx.fill();

        const shards = [
          { x: -7, y: -3, s: 10 * scaleRatio, rot: -0.35, c1: '#e0f2fe', c2: '#38bdf8' },
          { x: 7, y: 2, s: 9 * scaleRatio, rot: 0.4, c1: '#f0f9ff', c2: '#0ea5e9' },
          { x: -2, y: 6, s: 8 * scaleRatio, rot: 0.15, c1: '#bae6fd', c2: '#0284c7' },
          { x: 0, y: -2, s: 12 * scaleRatio, rot: 0.1, c1: '#ffffff', c2: '#7dd3fc' },
        ];

        for (const sh of shards) {
          ctx.save();
          ctx.translate(sh.x, sh.y);
          ctx.rotate(sh.rot);
          const cg = ctx.createLinearGradient(-sh.s, -sh.s, sh.s, sh.s);
          cg.addColorStop(0, sh.c1);
          cg.addColorStop(1, sh.c2);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.moveTo(0, -sh.s);
          ctx.lineTo(sh.s * 0.72, -sh.s * 0.2);
          ctx.lineTo(sh.s * 0.52, sh.s * 0.85);
          ctx.lineTo(-sh.s * 0.58, sh.s * 0.8);
          ctx.lineTo(-sh.s * 0.78, -sh.s * 0.25);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Internal crystal facet bevel
          ctx.strokeStyle = 'rgba(2, 132, 199, 0.45)';
          ctx.beginPath();
          ctx.moveTo(0, -sh.s);
          ctx.lineTo(0, sh.s * 0.82);
          ctx.stroke();
          ctx.restore();
        }
      } else if (style === 'aphid') {
        // Plump glistening emerald honeydew aphid cluster
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, res.radius * 1.5);
        glow.addColorStop(0, 'rgba(132, 204, 22, 0.25)');
        glow.addColorStop(1, 'rgba(132, 204, 22, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, res.radius * 1.5, 0, Math.PI * 2);
        ctx.fill();

        const aphids = [
          { x: -8, y: -5, r: 8.5 * scaleRatio, a: 0.4 },
          { x: 8, y: -2, r: 9.5 * scaleRatio, a: -0.6 },
          { x: -1, y: 8, r: 8 * scaleRatio, a: 1.2 },
          { x: 1, y: -1, r: 7.5 * scaleRatio, a: -0.2 },
        ];
        for (const ap of aphids) {
          ctx.save();
          ctx.translate(ap.x, ap.y);
          ctx.rotate(ap.a + Math.sin(state.time * 2.5 + ap.x) * 0.08);
          const ag = ctx.createRadialGradient(-ap.r * 0.3, -ap.r * 0.3, 1, 0, 0, ap.r);
          ag.addColorStop(0, '#d9f99d');
          ag.addColorStop(0.55, '#65a30d');
          ag.addColorStop(1, '#365314');
          ctx.fillStyle = ag;
          ctx.beginPath();
          ctx.ellipse(0, 0, ap.r, ap.r * 0.78, 0, 0, Math.PI * 2);
          ctx.fill();

          // Glossy honeydew droplet highlight
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.beginPath();
          ctx.ellipse(-ap.r * 0.28, -ap.r * 0.25, ap.r * 0.28, ap.r * 0.16, -0.4, 0, Math.PI * 2);
          ctx.fill();

          // Golden honeydew bead at rear
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(-ap.r * 0.85, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Detailed Amber-Bronze Giant Beetle Carcass
        ctx.save();
        ctx.rotate(0.35);
        const rx = res.radius * 1.05 * scaleRatio;
        const ry = res.radius * 0.68 * scaleRatio;

        // Cracked armored shell gradient
        const cg = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, 2, 0, 0, rx);
        cg.addColorStop(0, '#fbbf24');
        cg.addColorStop(0.45, '#b45309');
        cg.addColorStop(1, '#451a03');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wing casing center seam & ribs
        ctx.strokeStyle = '#291002';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.85, 0);
        ctx.lineTo(rx * 0.85, 0);
        ctx.stroke();

        // Glossy specular sheen on carapace
        ctx.fillStyle = 'rgba(254, 243, 199, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.18, -ry * 0.32, rx * 0.45, ry * 0.18, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Crisp pill-free numeric readout with dark outline
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      const amountStr = `${Math.round(res.amount)}`;
      ctx.strokeText(amountStr, 0, res.radius + 15);
      ctx.fillStyle = style === 'sugar' ? '#bae6fd' : style === 'aphid' ? '#d9f99d' : '#fde68a';
      ctx.fillText(amountStr, 0, res.radius + 15);

      ctx.restore();
    }
  }

  /**
   * 3. Sculpted Organic Colony Buildings with Rooted Tendrils, 3D Chitin Domes & Bio-Cores
   */
  public renderBuildings(
    ctx: CanvasRenderingContext2D,
    buildings: BuildingEntity[],
    state: RenderContextState
  ) {
    const t = state.time;

    for (const b of buildings) {
      ctx.save();
      ctx.translate(b.worldX, b.worldY);

      const pulse = 0.5 + 0.5 * Math.sin(t * 3.0 + b.worldX * 0.01);

      // Slow aura ring for Defense Nest
      if (b.type === 'defense_nest' && b.hasSlowUpgrade) {
        const auraGrad = ctx.createRadialGradient(0, 0, b.radius, 0, 0, b.slowRadius);
        auraGrad.addColorStop(0, 'rgba(192, 132, 252, 0.14)');
        auraGrad.addColorStop(0.85, 'rgba(192, 132, 252, 0.05)');
        auraGrad.addColorStop(1, 'rgba(192, 132, 252, 0.25)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, b.slowRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(t * 0.25);
        ctx.strokeStyle = 'rgba(216, 180, 254, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, b.slowRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Ground contact shadow + organic anchoring roots
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(3, 6, b.radius * 1.15, b.radius * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();

      // Organic rooted tendrils gripping the mucus floor
      ctx.strokeStyle = 'rgba(42, 18, 56, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 + (b.gridX % 3) * 0.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (b.radius * 0.7), Math.sin(ang) * (b.radius * 0.7));
        ctx.quadraticCurveTo(
          Math.cos(ang + 0.2) * (b.radius * 1.05),
          Math.sin(ang + 0.2) * (b.radius * 1.05),
          Math.cos(ang) * (b.radius + 9),
          Math.sin(ang) * (b.radius + 9)
        );
        ctx.stroke();
      }

      // Animated RTS Selection Brackets if selected
      if (state.selectedBuildingId === b.id) {
        ctx.save();
        ctx.rotate(t * 0.6);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.4;
        const sr = b.radius + 9;
        for (let k = 0; k < 4; k++) {
          const a0 = (k * Math.PI) / 2 - 0.35;
          const a1 = (k * Math.PI) / 2 + 0.35;
          ctx.beginPath();
          ctx.arc(0, 0, sr, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (b.type === 'harvester') {
        // FORAGER NEST: Emerald Honeycomb Bio-Dome
        const g = ctx.createRadialGradient(-b.radius * 0.3, -b.radius * 0.35, 3, 0, 0, b.radius);
        g.addColorStop(0, b.mode === 'passive_siphon' ? '#34d399' : '#4ade80');
        g.addColorStop(0.55, b.mode === 'passive_siphon' ? '#047857' : '#15803d');
        g.addColorStop(1, '#052e16');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = b.mode === 'passive_siphon' ? '#6ee7b7' : '#4ade80';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Honeycomb amber nectar cells
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3;
          const hx = Math.cos(ang) * (b.radius * 0.5);
          const hy = Math.sin(ang) * (b.radius * 0.5);
          ctx.fillStyle = b.mode === 'stealth_worker' ? '#1f2937' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Central glowing hive entrance / nectar heart
        const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, b.radius * 0.45);
        if (b.mode === 'stealth_worker') {
          coreGrad.addColorStop(0, '#090d12');
          coreGrad.addColorStop(0.7, '#1e293b');
          coreGrad.addColorStop(1, '#34d399');
        } else {
          coreGrad.addColorStop(0, '#fef9c3');
          coreGrad.addColorStop(0.6, '#f59e0b');
          coreGrad.addColorStop(1, '#92400e');
        }
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * (0.38 + pulse * 0.05), 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'defense_nest') {
        // DEFENSE NEST: Barbed Violet Bio-Hive
        const g = ctx.createRadialGradient(-b.radius * 0.3, -b.radius * 0.3, 3, 0, 0, b.radius);
        g.addColorStop(0, '#c026d3');
        g.addColorStop(0.55, '#701a75');
        g.addColorStop(1, '#2e0a33');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 8 sharp chitin guard spikes
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          const len = i % 2 === 0 ? b.radius + 10 : b.radius + 6;
          ctx.fillStyle = '#f0abfc';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.14) * (b.radius - 3), Math.sin(ang - 0.14) * (b.radius - 3));
          ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
          ctx.lineTo(Math.cos(ang + 0.14) * (b.radius - 3), Math.sin(ang + 0.14) * (b.radius - 3));
          ctx.closePath();
          ctx.fill();
        }

        // Inner bio-chamber
        ctx.fillStyle = '#1e0522';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(240, 171, 252, ${(0.55 + pulse * 0.4).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.18, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'soldier_chamber') {
        // SOLDIER CHAMBER: Armored Crimson Chitin Barracks
        const g = ctx.createRadialGradient(-b.radius * 0.3, -b.radius * 0.3, 4, 0, 0, b.radius);
        g.addColorStop(0, '#e11d48');
        g.addColorStop(0.55, '#881337');
        g.addColorStop(1, '#310615');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Ridged armor carapace arcs
        ctx.strokeStyle = 'rgba(255, 228, 230, 0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, b.radius * 0.68, a, a + 1.2);
          ctx.stroke();
        }

        // Crossed mandible blades crest
        ctx.strokeStyle = '#fecdd3';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-7, 6);
        ctx.quadraticCurveTo(-2, -6, 7, -7);
        ctx.moveTo(7, 6);
        ctx.quadraticCurveTo(2, -6, -7, -7);
        ctx.stroke();

        // Incubating Soldier Egg indicator beside entrance during active production
        const isIncubating =
          !b.isConstructing &&
          (b.spawnedUnitIds?.length || 0) < (b.targetUnitCapacity || 1) &&
          (b.unitRespawnTimer || 0) > 0;
        if (isIncubating) {
          const eggProg = Math.min(1, (b.unitRespawnTimer || 0) / 8.0);
          const eggScale = 0.55 + eggProg * 0.55 + pulse * 0.08;
          ctx.save();
          ctx.translate(b.radius * 0.88, b.radius * 0.72);
          ctx.fillStyle = '#fde68a';
          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.2 * eggScale, 7.2 * eggScale, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.type === 'spitter_den') {
        // SPITTER DEN: Translucent Bubbling Acid Gland (2x1)
        const rx = b.radius * 1.32;
        const ry = b.radius * 0.74;
        const g = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, 4, 0, 0, rx);
        g.addColorStop(0, state.queenType === 'fire' ? '#f97316' : '#84cc16');
        g.addColorStop(0.55, state.queenType === 'fire' ? '#9a3412' : '#3f6212');
        g.addColorStop(1, state.queenType === 'fire' ? '#2c0b03' : '#142908');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = state.queenType === 'fire' ? '#fb923c' : '#a3e635';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Pulsing twin translucent acid/magma sacs
        const sac1 = 6.5 + Math.sin(t * 4) * 1.4;
        const sac2 = 7.2 + Math.cos(t * 4.2) * 1.4;
        const sacColor = state.queenType === 'fire' ? '#fde047' : '#d9f99d';
        ctx.fillStyle = sacColor;
        ctx.beginPath();
        ctx.arc(-12, 0, sac1, 0, Math.PI * 2);
        ctx.arc(12, 0, sac2, 0, Math.PI * 2);
        ctx.fill();

        // Specular membrane glints
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.arc(-14, -2.5, 2.2, 0, Math.PI * 2);
        ctx.arc(10, -2.5, 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Incubating Acid Spitter Egg beside the entrance during respawn
        const isSpitterIncubating =
          !b.isConstructing &&
          (b.spawnedUnitIds?.length || 0) < (b.targetUnitCapacity || 1) &&
          (b.unitRespawnTimer || 0) > 0;
        if (isSpitterIncubating) {
          const eggProg = Math.min(1, (b.unitRespawnTimer || 0) / 10.0);
          const eggScale = 0.55 + eggProg * 0.55 + pulse * 0.08;
          ctx.save();
          ctx.translate(rx * 0.85, ry * 0.85);
          ctx.fillStyle = '#d9f99d';
          ctx.strokeStyle = '#65a30d';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.4 * eggScale, 7.4 * eggScale, 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.type === 'titan_chamber') {
        // TITAN CHAMBER: Colossal Fortified 2x2 Citadel
        const isFire = state.queenType === 'fire';
        const g = ctx.createRadialGradient(-b.radius * 0.28, -b.radius * 0.28, 6, 0, 0, b.radius);
        g.addColorStop(0, isFire ? '#ea580c' : '#4f46e5');
        g.addColorStop(0.55, isFire ? '#7c2d12' : '#1e1b4b');
        g.addColorStop(1, '#090714');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isFire ? '#fb923c' : '#818cf8';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // 6 massive horned chitin buttresses
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3;
          ctx.fillStyle = isFire ? '#fdba74' : '#a5b4fc';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang - 0.16) * (b.radius - 6), Math.sin(ang - 0.16) * (b.radius - 6));
          ctx.lineTo(Math.cos(ang) * (b.radius + 14), Math.sin(ang) * (b.radius + 14));
          ctx.lineTo(Math.cos(ang + 0.16) * (b.radius - 6), Math.sin(ang + 0.16) * (b.radius - 6));
          ctx.closePath();
          ctx.fill();
        }

        // Inner armored forge core
        const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, b.radius * 0.52);
        coreGrad.addColorStop(0, isFire ? '#fef08a' : '#e0e7ff');
        coreGrad.addColorStop(0.5, isFire ? '#f97316' : '#6366f1');
        coreGrad.addColorStop(1, 'rgba(0,0,0,0.8)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * (0.44 + pulse * 0.06), 0, Math.PI * 2);
        ctx.fill();

        // Titan construction progress ring!
        if (b.isProducingTitan && b.titanProductionDuration && b.titanProductionTimer !== undefined) {
          const progress = 1 - Math.max(0, b.titanProductionTimer / b.titanProductionDuration);
          ctx.strokeStyle = isFire ? '#fde047' : '#38bdf8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, b.radius + 5, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
          ctx.stroke();
        }
      } else if (b.type === 'turret') {
        // SENTINEL TURRET: Armored Spire with Cyan Plasma Core
        const g = ctx.createRadialGradient(-b.radius * 0.25, -b.radius * 0.25, 2, 0, 0, b.radius);
        g.addColorStop(0, '#334155');
        g.addColorStop(0.6, '#0f172a');
        g.addColorStop(1, '#020617');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Rotating spine fins
        ctx.save();
        ctx.rotate(t * 0.9);
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 7, Math.sin(ang) * 7);
          ctx.lineTo(Math.cos(ang) * (b.radius + 6), Math.sin(ang) * (b.radius + 6));
          ctx.stroke();
        }
        ctx.restore();

        // Glowing plasma emitter core
        const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, 9);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.45, '#38bdf8');
        cg.addColorStop(1, 'rgba(2, 132, 199, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, 9 + pulse * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'mucus_spreader') {
        // MUCUS SPREADER: Throbbing Bioluminescent Creep Tumor
        const g = ctx.createRadialGradient(-b.radius * 0.2, -b.radius * 0.2, 2, 0, 0, b.radius);
        g.addColorStop(0, b.isActive ? '#e879f9' : '#9333ea');
        g.addColorStop(0.55, b.isActive ? '#7e22ce' : '#4c1d95');
        g.addColorStop(1, '#1e0633');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * (0.96 + pulse * 0.06), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.isActive ? '#f0abfc' : '#7e22ce';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Radiating pulsing bio-veins
        ctx.strokeStyle = b.isActive ? 'rgba(240, 171, 252, 0.55)' : 'rgba(168, 85, 247, 0.35)';
        ctx.lineWidth = 1.8;
        for (let i = 0; i < 5; i++) {
          const ang = (i * Math.PI * 2) / 5 + Math.sin(t * 1.5 + i) * 0.1;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * (b.radius + 11), Math.sin(ang) * (b.radius + 11));
          ctx.stroke();
        }

        // Luminescent center nucleus
        ctx.fillStyle = '#fae8ff';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5 + pulse * 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'storage_depot') {
        // STORAGE DEPOT: Vaulted Amber Honey Granary
        const g = ctx.createRadialGradient(-b.radius * 0.25, -b.radius * 0.25, 2, 0, 0, b.radius);
        g.addColorStop(0, '#fde68a');
        g.addColorStop(0.55, '#b45309');
        g.addColorStop(1, '#451a03');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.storageUpkeepPaused ? '#f43f5e' : '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 4 breathing honeycomb amber silos
        const breathR = 5.2 + pulse * 1.1;
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 + Math.PI / 4;
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * (b.radius * 0.56), Math.sin(ang) * (b.radius * 0.56), breathR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5 + pulse * 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === 'support_bastion') {
        // SUPPORT BASTION: Spiked Dark-Chitin Golden-Amber Conduit Hub (Active vs Dull/Terne when dry)
        const hasFuel = !b.isConstructing && (b.internalFood || 0) > 0;
        const g = ctx.createRadialGradient(-b.radius * 0.2, -b.radius * 0.2, 2, 0, 0, b.radius);
        g.addColorStop(0, hasFuel ? '#fde68a' : '#6b675f');
        g.addColorStop(0.55, hasFuel ? '#78350f' : '#3f3b35');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hasFuel ? '#f59e0b' : '#64748b';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // 8 radial armored resin nozzles
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4;
          ctx.fillStyle = hasFuel ? '#fbbf24' : '#57534e';
          ctx.beginPath();
          ctx.arc(Math.cos(ang) * (b.radius * 0.88), Math.sin(ang) * (b.radius * 0.88), 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Outer active shield pulse or dull inactive ring
        ctx.strokeStyle = hasFuel ? 'rgba(251, 191, 36, 0.62)' : 'rgba(120, 113, 108, 0.4)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 4 + (hasFuel ? pulse * 1.6 : 0), 0, Math.PI * 2);
        ctx.stroke();

        // Apex golden crystal (glowing when active, dull grey-amber when dry)
        ctx.fillStyle = hasFuel ? '#fef08a' : '#78716c';
        ctx.beginPath();
        ctx.arc(0, 0, 5.5 + (hasFuel ? pulse * 1.4 : 0), 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp rounded health bar above building
      const hpPct = Math.max(0, b.hp / b.maxHp);
      const barW = Math.max(34, b.radius * 1.7);
      const barH = 4.5;
      const barY = -b.radius - 10;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.fillRect(-barW / 2 - 1, barY - 1, barW + 2, barH + 2);
      ctx.fillStyle = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(-barW / 2, barY, barW * hpPct, barH);

      // Clean outlined building label
      ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      const shortLabel = b.type === 'harvester' ? 'Forager Nest' : b.name.split(' ')[0];
      ctx.strokeText(shortLabel, 0, b.radius + 15);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(shortLabel, 0, b.radius + 15);

      ctx.restore();
    }
  }

  /**
   * 4. Anatomically Detailed Articulated Ants (6 multi-jointed legs, glossy chitin, antennae, mandibles, royal & fire VFX)
   */
  public renderAnts(
    ctx: CanvasRenderingContext2D,
    ants: AntEntity[],
    state: RenderContextState
  ) {
    const t = state.time;

    for (const ant of ants) {
      ctx.save();
      ctx.translate(ant.x, ant.y);

      // Burrowed ("ENFOUI") worker crater mound
      if (ant.isCloaked) {
        this.renderBurrowedAnt(ctx, ant, t);
        ctx.restore();
        continue;
      }

      const isFlashing = ant.hitFlashTimer > 0;
      const isFireMode = state.queenType === 'fire' || ant.queenType === 'fire';
      const r = ant.radius;

      // Ground contact drop shadow (drawn in world space before rotation for consistent top-left light source)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.beginPath();
      ctx.ellipse(2.5, 4.5, r * 1.15, r * 0.72, ant.angle, 0, Math.PI * 2);
      ctx.fill();

      // Subtle royal aura under Queen
      if (ant.caste === 'queen') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.5);
        const auraR = r * (1.85 + pulse * 0.22);
        const auraGrad = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
        if (isFireMode) {
          auraGrad.addColorStop(0, 'rgba(249, 115, 22, 0.32)');
          auraGrad.addColorStop(0.6, 'rgba(234, 88, 12, 0.12)');
          auraGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
        } else {
          auraGrad.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
          auraGrad.addColorStop(0.6, 'rgba(217, 119, 6, 0.1)');
          auraGrad.addColorStop(1, 'rgba(217, 119, 6, 0)');
        }
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp animated tactical selection ring
      if (ant.selected) {
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, r + 7, r + 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(110, 231, 183, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, r + 10, r + 8.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.rotate(ant.angle);

      // 1. Articulated 6 Multi-Jointed Legs (Coxa -> Femur Knee -> Tibia/Tarsus)
      const legColor = isFlashing
        ? '#ffffff'
        : ant.caste === 'queen'
        ? isFireMode
          ? '#c2410c'
          : '#b45309'
        : ant.caste === 'titan'
        ? isFireMode
          ? '#9a3412'
          : '#334155'
        : ant.caste === 'soldier'
        ? '#451a1a'
        : '#27272a';

      ctx.strokeStyle = legColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const baseLegWidth = ant.caste === 'queen' ? 2.8 : ant.caste === 'titan' ? 2.6 : 1.5;

      const legWave = Math.sin(ant.legPhase);
      const legSpecs = [
        { ax: r * 0.25, kneeX: r * 0.55, kneeY: r * 0.95, tipX: r * 0.95, tipY: r * 1.45, dir: 1 },
        { ax: 0, kneeX: -r * 0.1, kneeY: r * 1.05, tipX: -r * 0.28, tipY: r * 1.58, dir: -1 },
        { ax: -r * 0.28, kneeX: -r * 0.72, kneeY: r * 0.98, tipX: -r * 1.25, tipY: r * 1.48, dir: 1 },
      ];

      for (let i = 0; i < 3; i++) {
        const sp = legSpecs[i];
        const swing = sp.dir * legWave * (r * 0.28);

        ctx.lineWidth = baseLegWidth;
        // Left leg
        ctx.beginPath();
        ctx.moveTo(sp.ax, -r * 0.22);
        ctx.lineTo(sp.kneeX + swing * 0.45, -sp.kneeY);
        ctx.lineTo(sp.tipX + swing, -sp.tipY);
        ctx.stroke();

        // Right leg (opposite tripod phase)
        ctx.beginPath();
        ctx.moveTo(sp.ax, r * 0.22);
        ctx.lineTo(sp.kneeX - swing * 0.45, sp.kneeY);
        ctx.lineTo(sp.tipX - swing, sp.tipY);
        ctx.stroke();
      }

      // 2. Swaying Articulated Antennae
      const antSway = Math.sin(t * 5 + ant.legPhase * 0.5) * 2.2;
      ctx.strokeStyle = isFlashing ? '#ffffff' : isFireMode ? '#fb923c' : '#a1a1aa';
      ctx.lineWidth = ant.caste === 'queen' ? 1.6 : 1.1;
      ctx.beginPath();
      ctx.moveTo(r * 0.85, -r * 0.16);
      ctx.quadraticCurveTo(r * 1.2, -r * 0.48, r * 1.48, -r * 0.6 + antSway * 0.4);
      ctx.moveTo(r * 0.85, r * 0.16);
      ctx.quadraticCurveTo(r * 1.2, r * 0.48, r * 1.48, r * 0.6 - antSway * 0.4);
      ctx.stroke();

      // 3. Sculpted Segmented Gaster (Abdomen) with Glossy Chitin Specular Highlight
      const abdX = -r * 0.78;
      const abdRx = ant.caste === 'queen' ? r * 1.12 : ant.caste === 'spitter' ? r * 0.98 : r * 0.88;
      const abdRy = ant.caste === 'queen' ? r * 0.68 : ant.caste === 'spitter' ? r * 0.66 : r * 0.54;

      const palette = this.getAntPalette(ant.caste, isFireMode);
      const abdGrad = ctx.createRadialGradient(abdX + abdRx * 0.2, -abdRy * 0.35, 1, abdX, 0, abdRx * 1.1);
      if (isFlashing) {
        abdGrad.addColorStop(0, '#ffffff');
        abdGrad.addColorStop(1, '#e2e8f0');
      } else {
        abdGrad.addColorStop(0, palette.abdHi);
        abdGrad.addColorStop(0.55, palette.abdMid);
        abdGrad.addColorStop(1, palette.abdDark);
      }

      ctx.fillStyle = abdGrad;
      ctx.beginPath();
      ctx.ellipse(abdX, 0, abdRx, abdRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Anatomical tergite chitin segmentation stripes across abdomen
      if (!isFlashing) {
        ctx.strokeStyle = palette.stripe;
        ctx.lineWidth = ant.caste === 'queen' ? 1.8 : 1.1;
        for (const frac of [-0.35, 0, 0.32]) {
          const sx = abdX + abdRx * frac;
          const halfH = Math.sqrt(Math.max(0.05, 1 - frac * frac)) * abdRy * 0.88;
          ctx.beginPath();
          ctx.moveTo(sx, -halfH);
          ctx.quadraticCurveTo(sx - 2.5, 0, sx, halfH);
          ctx.stroke();
        }

        // Specular chitin top glint
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(abdX + abdRx * 0.12, -abdRy * 0.36, abdRx * 0.42, abdRy * 0.16, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Special Caste Dorsal Details
      if (isFireMode && (ant.caste === 'titan' || ant.caste === 'queen')) {
        // Pulsing molten volcanic dorsal vents
        const ember = 0.65 + 0.35 * Math.sin(t * 7 + ant.x);
        ctx.fillStyle = `rgba(254, 240, 138, ${ember.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(abdX - r * 0.15, -3.2, 2.4, 0, Math.PI * 2);
        ctx.arc(abdX - r * 0.15, 3.2, 2.4, 0, Math.PI * 2);
        ctx.arc(abdX + r * 0.28, 0, 3.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (ant.caste === 'spitter' && !isFlashing) {
        // Glowing translucent bio-acid bladder veins (or dorsal mortar cannon for Heavy Artillery Form 2)
        ctx.fillStyle = isFireMode ? 'rgba(251, 146, 60, 0.65)' : 'rgba(190, 242, 100, 0.65)';
        ctx.beginPath();
        ctx.ellipse(abdX - 1, 0, abdRx * 0.55, abdRy * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        if (ant.spitterForm === 'heavy') {
          ctx.fillStyle = '#d6c29f';
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-r * 0.35, -r * 0.24, r * 1.28, r * 0.48, 3);
          ctx.fill();
          ctx.stroke();
        }
        if (ant.isMorphing) {
          const mp = 1 - (ant.morphTimer ?? 0) / Math.max(0.1, ant.morphDuration || 4);
          const pulseEgg = 1 + Math.sin(t * 7) * 0.08;
          ctx.fillStyle = 'rgba(217, 249, 157, 0.9)';
          ctx.strokeStyle = '#65a30d';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * (1.1 + mp * 0.3) * pulseEgg, r * (0.9 + mp * 0.25) * pulseEgg, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (ant.caste === 'titan' && !isFlashing) {
        // Armored dorsal carapace chevron plates
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(abdX - 3, -abdRy * 0.55);
        ctx.lineTo(abdX + 5, 0);
        ctx.lineTo(abdX - 3, abdRy * 0.55);
        ctx.stroke();
      }

      // 4. Sculpted Thorax (Mesosoma)
      const thGrad = ctx.createRadialGradient(r * 0.08, -r * 0.14, 1, 0, 0, r * 0.55);
      if (isFlashing) {
        thGrad.addColorStop(0, '#ffffff');
        thGrad.addColorStop(1, '#e2e8f0');
      } else {
        thGrad.addColorStop(0, palette.thoraxHi);
        thGrad.addColorStop(1, palette.thoraxDark);
      }
      ctx.fillStyle = thGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.48, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 5. Armored Head with Compound Eyes & Curved Serrated Mandibles
      const headX = r * 0.66;
      const headRx = ant.caste === 'soldier' || ant.caste === 'titan' ? r * 0.46 : r * 0.4;
      const headRy = ant.caste === 'soldier' || ant.caste === 'titan' ? r * 0.44 : r * 0.36;

      const headGrad = ctx.createRadialGradient(headX + 1.5, -headRy * 0.3, 1, headX, 0, headRx * 1.1);
      if (isFlashing) {
        headGrad.addColorStop(0, '#ffffff');
        headGrad.addColorStop(1, '#e2e8f0');
      } else {
        headGrad.addColorStop(0, palette.headHi);
        headGrad.addColorStop(1, palette.headDark);
      }
      ctx.fillStyle = headGrad;
      ctx.beginPath();
      ctx.ellipse(headX, 0, headRx, headRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Glossy compound eyes
      if (!isFlashing) {
        ctx.fillStyle = isFireMode && (ant.caste === 'queen' || ant.caste === 'titan') ? '#fef08a' : '#09090b';
        ctx.beginPath();
        ctx.ellipse(headX + headRx * 0.28, -headRy * 0.58, 1.9, 1.3, 0.4, 0, Math.PI * 2);
        ctx.ellipse(headX + headRx * 0.28, headRy * 0.58, 1.9, 1.3, -0.4, 0, Math.PI * 2);
        ctx.fill();

        // Eye specular glint
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.arc(headX + headRx * 0.32, -headRy * 0.62, 0.6, 0, Math.PI * 2);
        ctx.arc(headX + headRx * 0.32, headRy * 0.54, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Royal Golden / Volcanic Crown Crest on Queen
      if (ant.caste === 'queen' && !isFlashing) {
        ctx.fillStyle = isFireMode ? '#fde047' : '#fbbf24';
        ctx.strokeStyle = isFireMode ? '#ea580c' : '#92400e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(headX - 3, -5.5);
        ctx.lineTo(headX + 3, -3);
        ctx.lineTo(headX - 1, 0);
        ctx.lineTo(headX + 3, 3);
        ctx.lineTo(headX - 3, 5.5);
        ctx.lineTo(headX - 5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Curved Pincer Mandibles (animated bite when attacking or digging!)
      const jawSpread =
        ant.state === 'attacking' || ant.state === 'digging'
          ? Math.abs(Math.sin(t * 16)) * 3.5
          : 0;
      ctx.strokeStyle = isFlashing ? '#ffffff' : isFireMode ? '#fcd34d' : '#f1f5f9';
      ctx.lineWidth = ant.caste === 'queen' || ant.caste === 'titan' ? 2.6 : ant.caste === 'soldier' ? 2.2 : 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(headX + headRx * 0.55, -headRy * 0.4);
      ctx.quadraticCurveTo(headX + headRx * 1.15, -headRy * 0.85 - jawSpread, headX + headRx * 1.45, -headRy * 0.25 - jawSpread * 0.4);
      ctx.moveTo(headX + headRx * 0.55, headRy * 0.4);
      ctx.quadraticCurveTo(headX + headRx * 1.15, headRy * 0.85 + jawSpread, headX + headRx * 1.45, headRy * 0.25 + jawSpread * 0.4);
      ctx.stroke();

      // Team Crest Dot on Thorax
      if (ant.team) {
        const teamColors: Record<string, string> = {
          red: '#ef4444',
          blue: '#3b82f6',
          green: '#10b981',
          purple: '#a855f7',
        };
        ctx.fillStyle = teamColors[ant.team] || '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, ant.caste === 'queen' ? 4.2 : 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }

      // Harvested glowing food nugget carried in mandibles!
      if (ant.carryingAmount > 0) {
        const fg = ctx.createRadialGradient(headX + headRx * 1.1, -1, 0.5, headX + headRx * 1.1, 0, 5.5);
        fg.addColorStop(0, '#dcfce7');
        fg.addColorStop(0.55, '#22c55e');
        fg.addColorStop(1, '#15803d');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(headX + headRx * 1.1, 0, 4.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // CTF Sacred Relic Flag attached to carrier
      if (ant.hasFlag) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r - 22);
        ctx.stroke();

        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(0, -r - 22);
        ctx.lineTo(16, -r - 17);
        ctx.lineTo(0, -r - 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.restore();

      // Clean framed Health Bar & Queen Energy Bar
      if (ant.hp < ant.maxHp || ant.caste === 'queen' || ant.selected) {
        const hpPercent = Math.max(0, ant.hp / ant.maxHp);
        const barW = Math.max(22, r * 2.1);
        const barH = ant.caste === 'queen' ? 4 : 3;
        const verticalClearance = ant.caste === 'queen' || ant.caste === 'titan' ? r * 1.48 : r * 1.12;
        const barY = ant.y - verticalClearance - 8;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(ant.x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);

        ctx.fillStyle =
          ant.caste === 'queen'
            ? isFireMode
              ? '#f97316'
              : '#f59e0b'
            : hpPercent > 0.5
            ? '#10b981'
            : hpPercent > 0.25
            ? '#f59e0b'
            : '#ef4444';
        ctx.fillRect(ant.x - barW / 2, barY, barW * hpPercent, barH);

        // Queen Energy Bar (Cyan)
        if (ant.caste === 'queen') {
          const energyPercent = Math.max(0, Math.min(1, (ant.energy || 0) / (ant.maxEnergy || 250)));
          ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
          ctx.fillRect(ant.x - barW / 2 - 1, barY - 5, barW + 2, 3.5);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(ant.x - barW / 2, barY - 4.5, barW * energyPercent, 2.5);
        }
      }
    }
  }

  private getAntPalette(caste: AntEntity['caste'], isFire: boolean) {
    if (caste === 'queen') {
      return isFire
        ? { abdHi: '#f97316', abdMid: '#9a3412', abdDark: '#431407', thoraxHi: '#fb923c', thoraxDark: '#7c2d12', headHi: '#ea580c', headDark: '#431407', stripe: 'rgba(254, 215, 170, 0.45)' }
        : { abdHi: '#fbbf24', abdMid: '#b45309', abdDark: '#451a03', thoraxHi: '#f59e0b', thoraxDark: '#78350f', headHi: '#d97706', headDark: '#451a03', stripe: 'rgba(254, 243, 199, 0.42)' };
    }
    if (caste === 'titan') {
      return isFire
        ? { abdHi: '#c2410c', abdMid: '#57190a', abdDark: '#1c0703', thoraxHi: '#ea580c', thoraxDark: '#431407', headHi: '#f97316', headDark: '#431407', stripe: 'rgba(251, 146, 60, 0.5)' }
        : { abdHi: '#64748b', abdMid: '#1e293b', abdDark: '#090d16', thoraxHi: '#475569', thoraxDark: '#0f172a', headHi: '#dc2626', headDark: '#450a0a', stripe: 'rgba(148, 163, 184, 0.4)' };
    }
    if (caste === 'spitter') {
      return isFire
        ? { abdHi: '#fb923c', abdMid: '#c2410c', abdDark: '#431407', thoraxHi: '#572214', thoraxDark: '#230d07', headHi: '#ea580c', headDark: '#431407', stripe: 'rgba(254, 215, 170, 0.35)' }
        : { abdHi: '#a3e635', abdMid: '#4d7c0f', abdDark: '#1a2e05', thoraxHi: '#3f3f46', thoraxDark: '#18181b', headHi: '#365314', headDark: '#142107', stripe: 'rgba(217, 249, 157, 0.35)' };
    }
    if (caste === 'soldier') {
      return isFire
        ? { abdHi: '#dc2626', abdMid: '#7f1d1d', abdDark: '#2a0808', thoraxHi: '#991b1b', thoraxDark: '#3b0909', headHi: '#ea580c', headDark: '#450a0a', stripe: 'rgba(254, 202, 202, 0.3)' }
        : { abdHi: '#b91c1c', abdMid: '#7f1d1d', abdDark: '#2a0808', thoraxHi: '#52525b', thoraxDark: '#18181b', headHi: '#dc2626', headDark: '#450a0a', stripe: 'rgba(254, 202, 202, 0.28)' };
    }
    if (caste === 'temp_guard') {
      return { abdHi: '#c026d3', abdMid: '#701a75', abdDark: '#2e0a33', thoraxHi: '#86198f', thoraxDark: '#3b0764', headHi: '#a21caf', headDark: '#2e0a33', stripe: 'rgba(240, 171, 252, 0.35)' };
    }
    // Worker
    return { abdHi: '#52525b', abdMid: '#27272a', abdDark: '#09090b', thoraxHi: '#3f3f46', thoraxDark: '#18181b', headHi: '#3f3f46', headDark: '#09090b', stripe: 'rgba(161, 161, 170, 0.25)' };
  }

  private renderBurrowedAnt(ctx: CanvasRenderingContext2D, ant: AntEntity, t: number) {
    const pulse = 1 + Math.sin(t * 4.5 + ant.legPhase) * 0.08;

    // Outer excavated soil mound
    ctx.fillStyle = '#221408';
    ctx.beginPath();
    ctx.ellipse(0, 0, (ant.radius + 6.5) * pulse, (ant.radius + 3.5) * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rim highlight crust
    ctx.fillStyle = '#3f2412';
    ctx.beginPath();
    ctx.ellipse(0, -0.5, (ant.radius + 3.5) * pulse, (ant.radius + 1.8) * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fissure crater hole
    ctx.fillStyle = '#090402';
    ctx.beginPath();
    ctx.ellipse(0, 0, ant.radius * 0.56, ant.radius * 0.4, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Soil pebbles
    ctx.fillStyle = '#522f17';
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5 + 0.4;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * (ant.radius + 3.5), Math.sin(ang) * (ant.radius * 0.72), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subterranean bioluminescent presence glow
    const isCarryingFood = ant.carryingType === 'food' && ant.carryingAmount > 0;
    const glowRadius = isCarryingFood ? ant.radius * 0.95 : ant.radius * 0.7;
    const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, glowRadius * pulse);
    grad.addColorStop(0, isCarryingFood ? 'rgba(245, 158, 11, 0.6)' : 'rgba(52, 211, 153, 0.45)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, glowRadius * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Twitching subterranean antennae
    const twitch = Math.sin(t * 9) * 2.8;
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -ant.radius * 0.2);
    ctx.quadraticCurveTo(-5 + twitch, -ant.radius * 0.9, -7 + twitch, -ant.radius * 1.3);
    ctx.moveTo(2, -ant.radius * 0.2);
    ctx.quadraticCurveTo(5 - twitch, -ant.radius * 0.9, 7 - twitch, -ant.radius * 1.3);
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(-7 + twitch, -ant.radius * 1.3, 1.3, 0, Math.PI * 2);
    ctx.arc(7 - twitch, -ant.radius * 1.3, 1.3, 0, Math.PI * 2);
    ctx.fill();

    if (ant.selected) {
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, ant.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.95)';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ENFOUI', 0, -ant.radius - 12);
    }
  }

  /**
   * 5. Seven Distinct Anatomically Sculpted Predator Enemy Species
   */
  public renderEnemyBody(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, t: number) {
    const isFlashing = enemy.hitFlashTimer > 0;
    const r = enemy.radius;
    const walkWave = Math.sin(t * 14 + enemy.x * 0.08 + enemy.y * 0.08);
    const isBoss =
      enemy.type === 'beetle_boss' || enemy.type === 'mantis_boss' || enemy.type === 'termite_queen';

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(3, 5, r * 1.2, r * 0.8, enemy.angle, 0, Math.PI * 2);
    ctx.fill();

    // Menacing Boss Ground Aura
    if (isBoss) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      const bg = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * (1.75 + pulse * 0.2));
      bg.addColorStop(0, 'rgba(220, 38, 38, 0.3)');
      bg.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.75 + pulse * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // Attack windup telegraph ring
    if (enemy.isTelegraphing) {
      const pulse = 0.7 + 0.3 * Math.sin(t * 18);
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.12 * pulse).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.range, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.rotate(enemy.angle);

    if (enemy.type === 'spider') {
      // 8-LEGGED ARACHNID SPIDER
      ctx.strokeStyle = isFlashing ? '#ffffff' : '#18181b';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const baseA = -0.85 + i * 0.56;
        const sw = (i % 2 === 0 ? 1 : -1) * walkWave * 3.5;
        // Left
        ctx.beginPath();
        ctx.moveTo(Math.cos(baseA) * (r * 0.3), -r * 0.2);
        ctx.lineTo(Math.cos(baseA) * (r * 1.05) + sw * 0.5, -r * 1.15);
        ctx.lineTo(Math.cos(baseA) * (r * 1.55) + sw, -r * 1.55);
        ctx.stroke();
        // Right
        ctx.beginPath();
        ctx.moveTo(Math.cos(baseA) * (r * 0.3), r * 0.2);
        ctx.lineTo(Math.cos(baseA) * (r * 1.05) - sw * 0.5, r * 1.15);
        ctx.lineTo(Math.cos(baseA) * (r * 1.55) - sw, r * 1.55);
        ctx.stroke();
      }

      // Bulbous dark velvety abdomen with crimson hourglass mark
      const g = ctx.createRadialGradient(-r * 0.65, -r * 0.25, 2, -r * 0.65, 0, r * 0.9);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#3f3f46');
      g.addColorStop(1, isFlashing ? '#e2e8f0' : '#09090b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.65, 0, r * 0.85, r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!isFlashing) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(-r * 0.9, -3.5);
        ctx.lineTo(-r * 0.45, 0);
        ctx.lineTo(-r * 0.9, 3.5);
        ctx.closePath();
        ctx.fill();
      }

      // Cephalothorax + glowing red spider eye cluster
      ctx.fillStyle = isFlashing ? '#ffffff' : '#18181b';
      ctx.beginPath();
      ctx.ellipse(r * 0.35, 0, r * 0.46, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!isFlashing) {
        ctx.fillStyle = '#ef4444';
        for (const [ex, ey, er] of [[r * 0.68, -2.5, 1.5], [r * 0.68, 2.5, 1.5], [r * 0.56, -5, 1.1], [r * 0.56, 5, 1.1]]) {
          ctx.beginPath();
          ctx.arc(ex, ey, er, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (enemy.type === 'centipede') {
      // SINUOUS MULTI-SEGMENTED ARMORED CENTIPEDE
      const segs = 5;
      for (let s = segs - 1; s >= 0; s--) {
        const sx = r * 0.6 - s * (r * 0.58);
        const sy = Math.sin(t * 10 - s * 0.9) * (s * 1.4);
        const sr = r * (s === 0 ? 0.52 : 0.46 - s * 0.03);

        // Flickering crimson legs per segment
        ctx.strokeStyle = isFlashing ? '#ffffff' : '#f97316';
        ctx.lineWidth = 1.6;
        const legSw = Math.sin(t * 18 + s) * 3;
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr * 0.5);
        ctx.lineTo(sx - 3 + legSw, sy - sr * 1.65);
        ctx.moveTo(sx, sy + sr * 0.5);
        ctx.lineTo(sx - 3 - legSw, sy + sr * 1.65);
        ctx.stroke();

        // Armored burgundy segment plate
        const sg = ctx.createRadialGradient(sx, sy - sr * 0.3, 1, sx, sy, sr);
        sg.addColorStop(0, isFlashing ? '#ffffff' : s === 0 ? '#ef4444' : '#b91c1c');
        sg.addColorStop(1, isFlashing ? '#e2e8f0' : '#450a0a');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(sx, sy, sr * 1.05, sr * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Venomous pincers
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(r * 0.9, -4);
      ctx.lineTo(r * 1.4, -7);
      ctx.moveTo(r * 0.9, 4);
      ctx.lineTo(r * 1.4, 7);
      ctx.stroke();
    } else if (enemy.type === 'spitter_bug') {
      // TOXIC BOMBARDIER SPITTER BEETLE
      this.drawInsectLegs(ctx, r, walkWave, isFlashing ? '#ffffff' : '#1e293b', 1.8);

      // Bloated glowing toxic sac abdomen
      const g = ctx.createRadialGradient(-r * 0.55, -r * 0.25, 2, -r * 0.55, 0, r * 0.95);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#d9f99d');
      g.addColorStop(0.55, isFlashing ? '#e2e8f0' : '#65a30d');
      g.addColorStop(1, '#1a2e05');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, 0, r * 0.9, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warning stripes
      if (!isFlashing) {
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, -r * 0.5);
        ctx.lineTo(-r * 0.8, r * 0.5);
        ctx.moveTo(-r * 0.35, -r * 0.62);
        ctx.lineTo(-r * 0.35, r * 0.62);
        ctx.stroke();
      }

      // Dark head + glowing acid eyes
      ctx.fillStyle = isFlashing ? '#ffffff' : '#18181b';
      ctx.beginPath();
      ctx.ellipse(r * 0.55, 0, r * 0.45, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!isFlashing) {
        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.arc(r * 0.75, -3.5, 2, 0, Math.PI * 2);
        ctx.arc(r * 0.75, 3.5, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (enemy.type === 'beetle_boss') {
      // COLOSSAL HORNED RHINOCEROS SCARAB BOSS
      this.drawInsectLegs(ctx, r, walkWave, isFlashing ? '#ffffff' : '#292524', 3.4);

      // Iridescent obsidian-bronze wing casing
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 3, -r * 0.25, 0, r * 1.15);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#a8a29e');
      g.addColorStop(0.35, isFlashing ? '#e2e8f0' : '#44403c');
      g.addColorStop(0.75, '#1c1917');
      g.addColorStop(1, '#09090b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.25, 0, r * 1.05, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Elytra center ridge & armor studs
      ctx.strokeStyle = '#0c0a09';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-r * 1.25, 0);
      ctx.lineTo(r * 0.4, 0);
      ctx.stroke();

      // Heavy armored pronotum head
      ctx.fillStyle = isFlashing ? '#ffffff' : '#292524';
      ctx.beginPath();
      ctx.ellipse(r * 0.6, 0, r * 0.48, r * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();

      // Colossal Curved Rhinoceros Horn
      ctx.fillStyle = isFlashing ? '#ffffff' : '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, -5);
      ctx.lineTo(r * 1.65, -2);
      ctx.lineTo(r * 1.75, 0);
      ctx.lineTo(r * 1.65, 2);
      ctx.lineTo(r * 0.78, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing crimson boss eyes
      if (!isFlashing) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(r * 0.82, -7, 2.8, 0, Math.PI * 2);
        ctx.arc(r * 0.82, 7, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (enemy.type === 'mantis_boss') {
      // RAZOR SCYTHE MANTIS BOSS
      this.drawInsectLegs(ctx, r, walkWave, isFlashing ? '#ffffff' : '#14532d', 2.6);

      // Sleek elongated emerald-crimson wing thorax
      const g = ctx.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#15803d');
      g.addColorStop(0.6, isFlashing ? '#e2e8f0' : '#4ade80');
      g.addColorStop(1, '#14532d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.45, 0, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Triangular Mantis Head
      ctx.fillStyle = isFlashing ? '#ffffff' : '#22c55e';
      ctx.beginPath();
      ctx.moveTo(r * 0.9, 0);
      ctx.lineTo(r * 0.35, -r * 0.48);
      ctx.lineTo(r * 0.35, r * 0.48);
      ctx.closePath();
      ctx.fill();

      // Deadly Curved Crimson Scythe Forearms
      const slash = Math.sin(t * 8) * 3;
      ctx.strokeStyle = isFlashing ? '#ffffff' : '#f43f5e';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.35, -r * 0.35);
      ctx.lineTo(r * 1.05, -r * 0.95 - slash);
      ctx.lineTo(r * 1.55, -r * 0.35);
      ctx.moveTo(r * 0.35, r * 0.35);
      ctx.lineTo(r * 1.05, r * 0.95 + slash);
      ctx.lineTo(r * 1.55, r * 0.35);
      ctx.stroke();
    } else if (enemy.type === 'termite_queen') {
      // SWOLLEN ROYAL TERMITE MATRIARCH BOSS
      this.drawInsectLegs(ctx, r, walkWave, isFlashing ? '#ffffff' : '#92400e', 2.8);
      const pulse = 1 + Math.sin(t * 3.5) * 0.05;

      // Enormous translucent pale-gold segmented brood sac
      const g = ctx.createRadialGradient(-r * 0.55, -r * 0.25, 4, -r * 0.55, 0, r * 1.25);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#fef9c3');
      g.addColorStop(0.6, isFlashing ? '#e2e8f0' : '#eab308');
      g.addColorStop(1, '#713f12');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, 0, r * 1.2 * pulse, r * 0.82 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brood stripes
      ctx.strokeStyle = 'rgba(113, 63, 18, 0.55)';
      ctx.lineWidth = 2.2;
      for (const f of [-0.9, -0.55, -0.2]) {
        ctx.beginPath();
        ctx.moveTo(r * f, -r * 0.65);
        ctx.lineTo(r * f, r * 0.65);
        ctx.stroke();
      }

      // Armored Mahogany Queen Head
      ctx.fillStyle = isFlashing ? '#ffffff' : '#9a3412';
      ctx.beginPath();
      ctx.ellipse(r * 0.65, 0, r * 0.5, r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // STANDARD TERMITE SOLDIER (Pale Cream Abdomen + Oversized Amber-Mahogany Jaw Head)
      this.drawInsectLegs(ctx, r, walkWave, isFlashing ? '#ffffff' : '#78350f', 1.6);

      const g = ctx.createRadialGradient(-r * 0.55, -r * 0.2, 1, -r * 0.55, 0, r * 0.85);
      g.addColorStop(0, isFlashing ? '#ffffff' : '#fef9c3');
      g.addColorStop(0.65, isFlashing ? '#e2e8f0' : '#d6b668');
      g.addColorStop(1, '#856426');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(-r * 0.6, 0, r * 0.85, r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();

      // Oversized soldier termite head
      const hg = ctx.createRadialGradient(r * 0.52, -r * 0.15, 1, r * 0.5, 0, r * 0.55);
      hg.addColorStop(0, isFlashing ? '#ffffff' : '#ea580c');
      hg.addColorStop(1, isFlashing ? '#e2e8f0' : '#7c2d12');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(r * 0.5, 0, r * 0.52, r * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();

      // Curved crushing jaws
      ctx.strokeStyle = isFlashing ? '#ffffff' : '#451a03';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.85, -3.5);
      ctx.quadraticCurveTo(r * 1.25, -7, r * 1.4, -2.5);
      ctx.moveTo(r * 0.85, 3.5);
      ctx.quadraticCurveTo(r * 1.25, 7, r * 1.4, 2.5);
      ctx.stroke();
    }
  }

  private drawInsectLegs(
    ctx: CanvasRenderingContext2D,
    r: number,
    walkWave: number,
    color: string,
    lineWidth: number
  ) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * r * 0.45;
      const sw = (i % 2 === 0 ? 1 : -1) * walkWave * (r * 0.25);
      ctx.beginPath();
      ctx.moveTo(ox, -r * 0.35);
      ctx.lineTo(ox - r * 0.2 + sw, -r * 1.35);
      ctx.moveTo(ox, r * 0.35);
      ctx.lineTo(ox - r * 0.2 - sw, r * 1.35);
      ctx.stroke();
    }
  }

  /**
   * 6. High-Craft Projectiles with Directional Comet Trails & Luminous Cores
   */
  public renderProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[]) {
    for (const p of projectiles) {
      ctx.save();
      const angle = Math.atan2(p.vy, p.vx);

      // Compute directional trail tail opposite to velocity
      const tailLen =
        p.type === 'fire_meteor' ? 28 : p.type === 'fire' ? 18 : p.type === 'spine' ? 16 : 14;
      const tailX = p.x - Math.cos(angle) * tailLen;
      const tailY = p.y - Math.sin(angle) * tailLen;

      if (!p.isFriendly) {
        const tg = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        tg.addColorStop(0, 'rgba(239, 68, 68, 0.9)');
        tg.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        ctx.fillStyle = '#fca5a5';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'fire_meteor') {
        // Colossal blazing volcanic meteor with fiery tail
        const tg = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        tg.addColorStop(0, 'rgba(251, 146, 60, 0.95)');
        tg.addColorStop(0.5, 'rgba(234, 88, 12, 0.55)');
        tg.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 16);
        glow.addColorStop(0, '#fef9c3');
        glow.addColorStop(0.45, '#f97316');
        glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'fire') {
        const tg = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        tg.addColorStop(0, 'rgba(251, 146, 60, 0.9)');
        tg.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 10);
        glow.addColorStop(0, '#fef9c3');
        glow.addColorStop(0.5, '#f97316');
        glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'spine') {
        // Redesigned Bio-Amber Barbed Venom Bolt with glowing amber wake and swept dark chitin fins
        const boltTailX = p.x - Math.cos(angle) * 22;
        const boltTailY = p.y - Math.sin(angle) * 22;
        const tg = ctx.createLinearGradient(p.x, p.y, boltTailX, boltTailY);
        tg.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        tg.addColorStop(0.4, 'rgba(245, 158, 11, 0.72)');
        tg.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(boltTailX, boltTailY);
        ctx.stroke();

        ctx.translate(p.x, p.y);
        ctx.rotate(angle);

        // Swept-back dark forged-chitin stabilizing barbs
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(-1, 0);
        ctx.lineTo(-9, -5.5);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-9, 5.5);
        ctx.closePath();
        ctx.fill();

        // Glowing golden-amber crystal spearhead
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-2, -3.2);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-2, 3.2);
        ctx.closePath();
        ctx.fill();

        // Incandescent white-gold tip core
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.ellipse(2.5, 0, 4.2, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'acid_heavy') {
        // Heavy Artillery Acid Mortar Shell with wide glowing lime-gold wake
        const mTailX = p.x - Math.cos(angle) * 24;
        const mTailY = p.y - Math.sin(angle) * 24;
        const tg = ctx.createLinearGradient(p.x, p.y, mTailX, mTailY);
        tg.addColorStop(0, 'rgba(217, 249, 157, 0.95)');
        tg.addColorStop(0.5, 'rgba(132, 204, 22, 0.65)');
        tg.addColorStop(1, 'rgba(101, 163, 13, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mTailX, mTailY);
        ctx.stroke();

        const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, 14);
        glow.addColorStop(0, '#fef08a');
        glow.addColorStop(0.45, '#a3e635');
        glow.addColorStop(1, 'rgba(101, 163, 13, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Redesigned Bio-Acid Spit Glob with bright lime-yellow core & trailing droplets
        const tg = ctx.createLinearGradient(p.x, p.y, tailX, tailY);
        tg.addColorStop(0, 'rgba(190, 242, 100, 0.95)');
        tg.addColorStop(1, 'rgba(132, 204, 22, 0)');
        ctx.strokeStyle = tg;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 9.5);
        glow.addColorStop(0, '#fef9c3');
        glow.addColorStop(0.5, '#84cc16');
        glow.addColorStop(1, 'rgba(132, 204, 22, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * 7. Luminous Particles with Soft Additive Glow
   */
  public renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
    for (const p of particles) {
      const ratio = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, p.size * (0.4 + ratio * 0.6)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * 8. Dynamic Additive Bioluminescent Lighting Pass (Queen, Buildings, Projectiles)
   */
  public renderDynamicLighting(
    ctx: CanvasRenderingContext2D,
    ants: AntEntity[],
    buildings: BuildingEntity[],
    state: RenderContextState
  ) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.88 + 0.12 * Math.sin(state.time * 2.8);

    // Warm golden / volcanic glow around Queens
    for (const ant of ants) {
      if (ant.caste !== 'queen' || ant.hp <= 0) continue;
      const isFire = state.queenType === 'fire' || ant.queenType === 'fire';
      const lightR = 145 * pulse;
      const g = ctx.createRadialGradient(ant.x, ant.y, 6, ant.x, ant.y, lightR);
      if (isFire) {
        g.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
        g.addColorStop(0.5, 'rgba(234, 88, 12, 0.08)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        g.addColorStop(0, 'rgba(251, 191, 36, 0.18)');
        g.addColorStop(0.5, 'rgba(217, 119, 6, 0.06)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ant.x, ant.y, lightR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle bioluminescent pools around Colony Structures
    for (const b of buildings) {
      if (b.hp <= 0) continue;
      let color = 'rgba(192, 132, 252, 0.12)';
      if (b.type === 'harvester') color = 'rgba(52, 211, 153, 0.12)';
      else if (b.type === 'turret') color = 'rgba(56, 189, 248, 0.14)';
      else if (b.type === 'soldier_chamber') color = 'rgba(244, 63, 94, 0.11)';
      else if (b.type === 'titan_chamber') color = state.queenType === 'fire' ? 'rgba(249, 115, 22, 0.18)' : 'rgba(129, 140, 248, 0.15)';

      const lr = b.radius * 2.5 * pulse;
      const g = ctx.createRadialGradient(b.worldX, b.worldY, 4, b.worldX, b.worldY, lr);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.worldX, b.worldY, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * 9. Screen-Space Atmospheric Cavern Spores & Cinematic Edge Vignette
   */
  public renderAtmosphereOverlay(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    this.initSpores();
    const cw = state.viewWidth;
    const ch = state.viewHeight;

    ctx.save();
    // Drifting subterranean bioluminescent spores (gentle parallax)
    for (const sp of this.spores) {
      const px = ((sp.x + state.time * sp.vx - state.cameraX * 0.00018) % 1 + 1) % 1;
      const py = ((sp.y + state.time * sp.vy - state.cameraY * 0.00018) % 1 + 1) % 1;
      const sx = px * cw;
      const sy = py * ch;
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * 2.4 + sp.phase);

      ctx.globalAlpha = sp.alpha * twinkle;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle cinematic subterranean vignette (keeps center 100% clear)
    ctx.globalAlpha = 1;
    const maxDim = Math.max(cw, ch);
    const vig = ctx.createRadialGradient(
      cw * 0.5,
      ch * 0.5,
      maxDim * 0.34,
      cw * 0.5,
      ch * 0.5,
      maxDim * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(6, 4, 3, 0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);
    ctx.restore();
  }
}
