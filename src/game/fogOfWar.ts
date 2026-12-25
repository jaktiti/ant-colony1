/**
 * Ant Colony - StarCraft II Arcade Sim
 * Classic RTS 3-State Fog of War (Brouillard de Guerre) Manager & Culling System
 *
 * Implements 3 distinct visual states:
 * 1. UNEXPLORED (Terra Incognita) : Zones never visited. Pitch-black opaque shroud (#000000).
 * 2. EXPLORED (In Shadow / Brouillard statique) : Visited in the past, out of active vision.
 *    Terrain and static elements remain visible but dimmed/shadowed.
 *    All dynamic elements (enemy units, creeps, patrols, active animations) are culled (isVisible = false).
 * 3. ACTIVE (Zone visible) : Area currently in direct line-of-sight of friendly colony.
 *    Terrain normal and all units/buildings visible in real time.
 */

export enum FogState {
  UNEXPLORED = 0, // Terra Incognita - Never visited by player
  EXPLORED = 1,   // In Shadow - Discovered, but currently out of sight
  VISIBLE = 2,    // Active Vision - Currently within player unit/building line of sight
}

export interface FogVisionSource {
  x: number;
  y: number;
  radius: number;
}

/**
 * FogTarget: Lightweight entity visibility component attached to dynamic entities
 * (enemies, rival units, creeps, projectiles).
 * Evaluates active visibility for local player and controls rendering culling (Renderer.enabled).
 */
export interface FogTarget {
  x: number;
  y: number;
  isVisible: boolean; // True only when inside active vision (State 2)
  fogState: FogState;
  setPosition: (x: number, y: number) => void;
  updateFogVisibility: (manager: FogOfWarManager) => boolean;
}

export class DynamicFogTarget implements FogTarget {
  public x: number;
  public y: number;
  public isVisible: boolean = false;
  public fogState: FogState = FogState.UNEXPLORED;

  constructor(x: number = 0, y: number = 0) {
    this.x = x;
    this.y = y;
  }

  public setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  public updateFogVisibility(manager: FogOfWarManager): boolean {
    this.fogState = manager.getFogStateAt(this.x, this.y);
    this.isVisible = this.fogState === FogState.VISIBLE;
    return this.isVisible;
  }
}

/**
 * FogOfWarManager: Centralized Fog of War coordinator.
 * Manages:
 * - Tile exploration grid (exploredGrid: Uint8Array)
 * - Persistent world-space exploration mask (explorationCanvas) for Terra Incognita
 * - Viewport-space active vision mask (activeFogCanvas) for real-time static fog carving
 * - Real-time dynamic entity visibility queries and culling
 */
export class FogOfWarManager {
  public isEnabled: boolean = true;
  public cols: number = 36;
  public rows: number = 36;
  public worldWidth: number = 2160;
  public worldHeight: number = 2160;
  public tileSize: number = 60;

  // Grid tracking explored tiles (0 = unexplored, 1 = explored)
  public exploredGrid: Uint8Array = new Uint8Array(36 * 36);

  // Cached active vision sources for current simulation frame
  private currentVisionSources: FogVisionSource[] = [];

  // Persistent World-Space Exploration Canvas (Terra Incognita)
  // Filled with #000000 initially; vision polygons punch through with destination-out permanently
  private explorationCanvas: HTMLCanvasElement | null = null;
  private explorationCtx: CanvasRenderingContext2D | null = null;

  // Dynamic Viewport-Space Active Fog Canvas (Shadow Veil + Active Holes)
  // Refreshed each frame with 60% shadow veil; active vision punches through dynamically
  private activeFogCanvas: HTMLCanvasElement | null = null;
  private activeFogCtx: CanvasRenderingContext2D | null = null;

  // Dedicated Minimap Fog Canvas
  private minimapFogCanvas: HTMLCanvasElement | null = null;
  private minimapFogCtx: CanvasRenderingContext2D | null = null;

  // Line-of-sight checker callback provided by engine / map grid
  private losChecker: ((x1: number, y1: number, x2: number, y2: number) => boolean) | null = null;

  constructor(cols: number = 36, rows: number = 36, worldWidth: number = 2160, worldHeight: number = 2160, tileSize: number = 60) {
    this.init(cols, rows, worldWidth, worldHeight, tileSize);
  }

  /**
   * Initializes or resets the Fog of War system for a given map configuration.
   */
  public init(cols: number, rows: number, worldWidth: number, worldHeight: number, tileSize: number = 60): void {
    this.cols = cols;
    this.rows = rows;
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.tileSize = tileSize;
    this.exploredGrid = new Uint8Array(cols * rows);
    this.currentVisionSources = [];

    if (typeof document !== 'undefined') {
      // Initialize persistent world exploration canvas
      if (!this.explorationCanvas) {
        this.explorationCanvas = document.createElement('canvas');
      }
      this.explorationCanvas.width = worldWidth;
      this.explorationCanvas.height = worldHeight;
      this.explorationCtx = this.explorationCanvas.getContext('2d');

      if (this.explorationCtx) {
        // Fill explorationCanvas with 100% opaque black (Terra Incognita)
        this.explorationCtx.globalCompositeOperation = 'source-over';
        this.explorationCtx.fillStyle = '#000000';
        this.explorationCtx.fillRect(0, 0, worldWidth, worldHeight);
      }
    }
  }

  /**
   * Sets the line-of-sight evaluation callback
   */
  public setLineOfSightChecker(checker: (x1: number, y1: number, x2: number, y2: number) => boolean): void {
    this.losChecker = checker;
  }

  /**
   * Updates Fog of War state for the current frame:
   * 1. Stores active vision sources
   * 2. Permanently carves active vision into the persistent exploration canvas
   * 3. Updates explored tiles in exploredGrid
   */
  public update(
    visionSources: FogVisionSource[],
    getVisionPolygon: (originX: number, originY: number, maxRadius: number, rayCount?: number) => Array<{ x: number; y: number }>
  ): void {
    this.currentVisionSources = visionSources;
    if (!this.isEnabled) return;

    // 1. Update persistent exploration canvas and explored grid
    if (this.explorationCtx && this.explorationCanvas) {
      this.explorationCtx.globalCompositeOperation = 'destination-out';
      this.explorationCtx.fillStyle = '#000000';

      for (let i = 0; i < visionSources.length; i++) {
        const s = visionSources[i];
        const poly = getVisionPolygon(s.x, s.y, s.radius, 48);
        if (poly.length > 2) {
          this.explorationCtx.beginPath();
          this.explorationCtx.moveTo(poly[0].x, poly[0].y);
          for (let p = 1; p < poly.length; p++) {
            this.explorationCtx.lineTo(poly[p].x, poly[p].y);
          }
          this.explorationCtx.closePath();
          this.explorationCtx.fill();
        }

        // Mark tiles within vision radius as explored in grid
        const minC = Math.max(0, Math.floor((s.x - s.radius) / this.tileSize));
        const maxC = Math.min(this.cols - 1, Math.floor((s.x + s.radius) / this.tileSize));
        const minR = Math.max(0, Math.floor((s.y - s.radius) / this.tileSize));
        const maxR = Math.min(this.rows - 1, Math.floor((s.y + s.radius) / this.tileSize));

        const radiusSq = s.radius * s.radius;
        for (let r = minR; r <= maxR; r++) {
          const tileCenterY = r * this.tileSize + this.tileSize / 2;
          for (let c = minC; c <= maxC; c++) {
            const tileCenterX = c * this.tileSize + this.tileSize / 2;
            const dx = tileCenterX - s.x;
            const dy = tileCenterY - s.y;
            if (dx * dx + dy * dy <= radiusSq) {
              if (dx * dx + dy * dy <= 45 * 45 || !this.losChecker || this.losChecker(s.x, s.y, tileCenterX, tileCenterY)) {
                this.exploredGrid[r * this.cols + c] = 1;
              }
            }
          }
        }
      }

      this.explorationCtx.globalCompositeOperation = 'source-over';
    } else {
      // Headless / test fallback: populate exploredGrid purely via geometry
      for (let i = 0; i < visionSources.length; i++) {
        const s = visionSources[i];
        const minC = Math.max(0, Math.floor((s.x - s.radius) / this.tileSize));
        const maxC = Math.min(this.cols - 1, Math.floor((s.x + s.radius) / this.tileSize));
        const minR = Math.max(0, Math.floor((s.y - s.radius) / this.tileSize));
        const maxR = Math.min(this.rows - 1, Math.floor((s.y + s.radius) / this.tileSize));

        const radiusSq = s.radius * s.radius;
        for (let r = minR; r <= maxR; r++) {
          const tileCenterY = r * this.tileSize + this.tileSize / 2;
          for (let c = minC; c <= maxC; c++) {
            const tileCenterX = c * this.tileSize + this.tileSize / 2;
            const dx = tileCenterX - s.x;
            const dy = tileCenterY - s.y;
            if (dx * dx + dy * dy <= radiusSq) {
              if (dx * dx + dy * dy <= 45 * 45 || !this.losChecker || this.losChecker(s.x, s.y, tileCenterX, tileCenterY)) {
                this.exploredGrid[r * this.cols + c] = 1;
              }
            }
          }
        }
      }
    }
  }

  /**
   * Checks whether a specific world coordinate is currently in active direct line-of-sight.
   */
  public isPositionInActiveVision(worldX: number, worldY: number): boolean {
    if (!this.isEnabled) return true;

    for (let i = 0; i < this.currentVisionSources.length; i++) {
      const s = this.currentVisionSources[i];
      const dx = worldX - s.x;
      const dy = worldY - s.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= s.radius * s.radius) {
        // Immediate proximity is always visible
        if (distSq <= 45 * 45) return true;
        // Check line of sight
        if (!this.losChecker || this.losChecker(s.x, s.y, worldX, worldY)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Returns the FogState (UNEXPLORED, EXPLORED, or VISIBLE) for a given world coordinate.
   */
  public getFogStateAt(worldX: number, worldY: number): FogState {
    if (!this.isEnabled) return FogState.VISIBLE;

    // 1. Is it currently in active field of vision?
    if (this.isPositionInActiveVision(worldX, worldY)) {
      return FogState.VISIBLE;
    }

    // 2. Has this tile ever been explored?
    const col = Math.floor(worldX / this.tileSize);
    const row = Math.floor(worldY / this.tileSize);
    if (col >= 0 && col < this.cols && row >= 0 && row < this.rows) {
      if (this.exploredGrid[row * this.cols + col] === 1) {
        return FogState.EXPLORED;
      }
    }

    // 3. Otherwise Terra Incognita
    return FogState.UNEXPLORED;
  }

  /**
   * Renders the 3-state Fog of War overlay onto the game viewport canvas:
   * - Unexplored: 100% black pitch darkness (#000000)
   * - Explored / Shadow: 58% dark translucent veil (rgba(8, 6, 4, 0.58))
   * - Active Vision: 0% opacity (100% clear vibrant terrain)
   */
  public renderViewportFog(
    ctx: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    viewWidth: number,
    viewHeight: number,
    cameraX: number,
    cameraY: number,
    cameraZoom: number,
    dpr: number,
    cameraShake: number,
    getVisionPolygon: (originX: number, originY: number, maxRadius: number, rayCount?: number) => Array<{ x: number; y: number }>
  ): void {
    if (!this.isEnabled) return;
    if (typeof document === 'undefined') return;

    // Ensure active fog canvas matches screen size
    if (!this.activeFogCanvas) {
      this.activeFogCanvas = document.createElement('canvas');
    }
    if (this.activeFogCanvas.width !== canvasWidth || this.activeFogCanvas.height !== canvasHeight) {
      this.activeFogCanvas.width = canvasWidth;
      this.activeFogCanvas.height = canvasHeight;
      this.activeFogCtx = this.activeFogCanvas.getContext('2d');
    }

    if (!this.activeFogCtx || !this.explorationCanvas) return;
    const fogCtx = this.activeFogCtx;

    // 1. Prepare Active Fog Canvas: Fill with the 58% static shadow veil
    fogCtx.resetTransform?.();
    fogCtx.clearRect(0, 0, canvasWidth, canvasHeight);
    fogCtx.fillStyle = 'rgba(8, 6, 4, 0.58)';
    fogCtx.fillRect(0, 0, canvasWidth, canvasHeight);

    // 2. Punch real-time active vision holes into the static shadow veil
    fogCtx.globalCompositeOperation = 'destination-out';
    fogCtx.save();
    fogCtx.scale(dpr, dpr);

    const shakeX = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 4 : 0;
    const shakeY = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 4 : 0;
    fogCtx.translate(shakeX, shakeY);
    fogCtx.scale(cameraZoom, cameraZoom);
    fogCtx.translate(-cameraX, -cameraY);

    // Frustum bounds for culling raycasts
    const minVisX = cameraX - 350;
    const maxVisX = cameraX + viewWidth / cameraZoom + 350;
    const minVisY = cameraY - 350;
    const maxVisY = cameraY + viewHeight / cameraZoom + 350;

    for (let i = 0; i < this.currentVisionSources.length; i++) {
      const s = this.currentVisionSources[i];
      if (
        s.x + s.radius < minVisX ||
        s.x - s.radius > maxVisX ||
        s.y + s.radius < minVisY ||
        s.y - s.radius > maxVisY
      ) {
        continue;
      }

      const visionPoly = getVisionPolygon(s.x, s.y, s.radius, 48);
      if (visionPoly.length > 2) {
        fogCtx.beginPath();
        fogCtx.moveTo(visionPoly[0].x, visionPoly[0].y);
        for (let p = 1; p < visionPoly.length; p++) {
          fogCtx.lineTo(visionPoly[p].x, visionPoly[p].y);
        }
        fogCtx.closePath();
        fogCtx.fillStyle = '#000000';
        fogCtx.fill();
      }
    }

    fogCtx.restore();
    fogCtx.globalCompositeOperation = 'source-over';

    // 3. Composite both masks onto main viewport:
    ctx.save();

    // A. Blit Active Fog Canvas (The 58% shadow veil over explored & out-of-sight areas)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.activeFogCanvas, 0, 0);

    // B. Blit Persistent Exploration Canvas (The 100% pitch-black mask over Terra Incognita)
    ctx.setTransform(
      dpr * cameraZoom,
      0,
      0,
      dpr * cameraZoom,
      (-cameraX * cameraZoom + shakeX) * dpr,
      (-cameraY * cameraZoom + shakeY) * dpr
    );
    ctx.drawImage(this.explorationCanvas, 0, 0);

    ctx.restore();
  }

  /**
   * Renders the 3-state Fog of War overlay onto the Minimap:
   * - Unexplored: solid black (#000000)
   * - Explored: 58% shadow veil
   * - Active vision: fully clear
   */
  public renderMinimapFog(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scaleX: number,
    scaleY: number,
    getVisionPolygon: (originX: number, originY: number, maxRadius: number, rayCount?: number) => Array<{ x: number; y: number }>
  ): void {
    if (!this.isEnabled) return;
    if (typeof document === 'undefined') return;

    if (!this.minimapFogCanvas) {
      this.minimapFogCanvas = document.createElement('canvas');
    }
    if (this.minimapFogCanvas.width !== width || this.minimapFogCanvas.height !== height) {
      this.minimapFogCanvas.width = width;
      this.minimapFogCanvas.height = height;
      this.minimapFogCtx = this.minimapFogCanvas.getContext('2d');
    }

    if (!this.minimapFogCtx || !this.explorationCanvas) return;
    const mCtx = this.minimapFogCtx;

    // 1. Prepare Minimap Fog: Fill with 60% shadow veil
    mCtx.clearRect(0, 0, width, height);
    mCtx.fillStyle = 'rgba(8, 6, 4, 0.60)';
    mCtx.fillRect(0, 0, width, height);

    // 2. Punch active vision holes on minimap
    mCtx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < this.currentVisionSources.length; i++) {
      const s = this.currentVisionSources[i];
      const poly = getVisionPolygon(s.x, s.y, s.radius, 24);
      if (poly.length > 2) {
        mCtx.beginPath();
        mCtx.moveTo(poly[0].x * scaleX, poly[0].y * scaleY);
        for (let p = 1; p < poly.length; p++) {
          mCtx.lineTo(poly[p].x * scaleX, poly[p].y * scaleY);
        }
        mCtx.closePath();
        mCtx.fillStyle = '#000000';
        mCtx.fill();
      }
    }
    mCtx.globalCompositeOperation = 'source-over';

    // 3. Draw minimap active shadow veil
    ctx.drawImage(this.minimapFogCanvas, 0, 0);

    // 4. Draw persistent Terra Incognita scaled to minimap
    ctx.drawImage(this.explorationCanvas, 0, 0, width, height);
  }
}
