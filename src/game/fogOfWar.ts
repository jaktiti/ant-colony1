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
 *
 * Performance Architecture:
 * - Precomputes an O(1) `visibleGrid` (`Uint8Array`) per fog tick with spatial source deduplication
 * - Uses a compact scaled `explorationCanvas` (<= 512px) and caches already-carved static cells
 * - Exposes `getTileFogState(col, row)` & `fogVersion` so 3D fog & minimap require zero per-frame raycasts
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

  // Fast O(1) active visibility grid updated each fog tick (0 = out of sight, 1 = currently visible)
  public visibleGrid: Uint8Array = new Uint8Array(36 * 36);

  // Monotonic counter bumped whenever visible/explored tiles change (used by 3D fog texture dirty-check)
  public fogVersion: number = 1;

  // Cached active vision sources for current simulation tick
  private currentVisionSources: FogVisionSource[] = [];

  // Spatial cache of already-carved exploration positions so stationary units/buildings never re-rasterize
  private carvedSourceKeys: Set<number> = new Set();
  private dedupSourceKeys: Set<number> = new Set();

  // Persistent World-Space Exploration Canvas (compact <= 512px for low RAM & instant blits)
  private explorationCanvas: HTMLCanvasElement | null = null;
  private explorationCtx: CanvasRenderingContext2D | null = null;
  private explorationScale: number = 1;

  // Dynamic Viewport-Space Active Fog Canvas (used only by 2D Canvas fallback renderer)
  private activeFogCanvas: HTMLCanvasElement | null = null;
  private activeFogCtx: CanvasRenderingContext2D | null = null;

  // Compact tile-resolution Minimap Fog Canvas (cols x rows — O(tiles), zero raycasts!)
  private minimapFogCanvas: HTMLCanvasElement | null = null;
  private minimapFogCtx: CanvasRenderingContext2D | null = null;
  private minimapFogImageData: ImageData | null = null;
  private lastMinimapFogVersion: number = -1;

  // Line-of-sight checker callback provided by engine / map grid
  private losChecker: ((x1: number, y1: number, x2: number, y2: number) => boolean) | null = null;

  // Optional blocked-tile checker so walls directly bordering visible open corridors are cleanly revealed
  private tileBlockedChecker: ((col: number, row: number) => boolean) | null = null;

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
    this.visibleGrid = new Uint8Array(cols * rows);
    this.currentVisionSources = [];
    this.carvedSourceKeys.clear();
    this.fogVersion++;
    this.lastMinimapFogVersion = -1;

    if (typeof document !== 'undefined') {
      // Scale exploration canvas to at most 512px (saves ~70MB VRAM on large/colossal maps)
      const maxDim = Math.max(1, worldWidth, worldHeight);
      this.explorationScale = Math.min(1, 512 / maxDim);
      const canvasW = Math.max(1, Math.round(worldWidth * this.explorationScale));
      const canvasH = Math.max(1, Math.round(worldHeight * this.explorationScale));

      if (!this.explorationCanvas) {
        this.explorationCanvas = document.createElement('canvas');
      }
      this.explorationCanvas.width = canvasW;
      this.explorationCanvas.height = canvasH;
      this.explorationCtx = this.explorationCanvas.getContext('2d');

      if (this.explorationCtx) {
        this.explorationCtx.globalCompositeOperation = 'source-over';
        this.explorationCtx.fillStyle = '#000000';
        this.explorationCtx.fillRect(0, 0, canvasW, canvasH);
      }

      // Reset minimap tile-resolution fog buffer
      this.minimapFogCanvas = document.createElement('canvas');
      this.minimapFogCanvas.width = cols;
      this.minimapFogCanvas.height = rows;
      this.minimapFogCtx = this.minimapFogCanvas.getContext('2d');
      this.minimapFogImageData = this.minimapFogCtx
        ? this.minimapFogCtx.createImageData(cols, rows)
        : null;
    }
  }

  /**
   * Clears cached exploration stamps (e.g., after a wall breaks so newly opened lines of sight carve immediately).
   */
  public invalidateExplorationCache(): void {
    this.carvedSourceKeys.clear();
    this.fogVersion++;
  }

  /**
   * Sets the line-of-sight evaluation callback
   */
  public setLineOfSightChecker(checker: (x1: number, y1: number, x2: number, y2: number) => boolean): void {
    this.losChecker = checker;
  }

  /**
   * Sets an optional blocked-tile checker so solid cavern wall faces directly bordering
   * any actively visible open tile are revealed (classic RTS wall-rim visibility).
   */
  public setTileBlockedChecker(checker: (col: number, row: number) => boolean): void {
    this.tileBlockedChecker = checker;
  }

  /**
   * Updates Fog of War state:
   * 1. Stores active vision sources (spatial deduplication avoids redundant work for clumped squads)
   * 2. Rebuilds O(1) `visibleGrid` & permanently updates `exploredGrid`
   * 3. Reveals the 1-tile solid wall rim directly bordering visible open tiles
   * 4. Incrementally carves newly visited vision polygons into the compact `explorationCanvas`
   */
  public update(
    visionSources: FogVisionSource[],
    getVisionPolygon: (originX: number, originY: number, maxRadius: number, rayCount?: number) => Array<{ x: number; y: number }>
  ): void {
    this.currentVisionSources = visionSources;
    if (!this.isEnabled) return;

    const totalTiles = this.cols * this.rows;
    const prevVisible = this.visibleGrid;
    // Track whether any tile visibility/exploration state actually changed to avoid needless GPU texture uploads
    let changed = false;

    // Temporary copy-free diff:
    // bit 2 (2) = was visible on previous tick
    // bit 1 (1) = newly marked visible by direct source LOS this tick
    // bit 4 (4) = newly marked visible as bordering wall rim this tick
    for (let i = 0; i < totalTiles; i++) {
      prevVisible[i] = prevVisible[i] ? 2 : 0;
    }

    this.dedupSourceKeys.clear();
    const scale = this.explorationScale;
    const canCarveCanvas = Boolean(this.explorationCtx && this.explorationCanvas);

    if (canCarveCanvas) {
      this.explorationCtx!.globalCompositeOperation = 'destination-out';
      this.explorationCtx!.fillStyle = '#000000';
    }

    const immediateProximitySq = 68 * 68;

    for (let i = 0; i < visionSources.length; i++) {
      const s = visionSources[i];
      // Quantize source to 12px cell + radius bucket for smooth movement reveals while deduplicating clumped squads
      const qx = Math.floor(s.x / 12);
      const qy = Math.floor(s.y / 12);
      const qr = Math.round(s.radius / 20);
      const cellKey = ((qx & 0x3ff) << 16) | ((qy & 0x3ff) << 6) | (qr & 0x3f);

      if (this.dedupSourceKeys.has(cellKey)) {
        continue;
      }
      this.dedupSourceKeys.add(cellKey);

      // 1. Incrementally carve persistent exploration canvas ONLY if this quantized source hasn't carved yet
      if (canCarveCanvas && !this.carvedSourceKeys.has(cellKey)) {
        this.carvedSourceKeys.add(cellKey);
        const poly = getVisionPolygon(s.x, s.y, s.radius, 36);
        if (poly.length > 2) {
          const eCtx = this.explorationCtx!;
          eCtx.beginPath();
          eCtx.moveTo(poly[0].x * scale, poly[0].y * scale);
          for (let p = 1; p < poly.length; p++) {
            eCtx.lineTo(poly[p].x * scale, poly[p].y * scale);
          }
          eCtx.closePath();
          eCtx.fill();
        }
      }

      // 2. Mark tiles within vision radius as visible + explored (skipping LOS if already visible this tick!)
      const minC = Math.max(0, Math.floor((s.x - s.radius) / this.tileSize));
      const maxC = Math.min(this.cols - 1, Math.floor((s.x + s.radius) / this.tileSize));
      const minR = Math.max(0, Math.floor((s.y - s.radius) / this.tileSize));
      const maxR = Math.min(this.rows - 1, Math.floor((s.y + s.radius) / this.tileSize));
      const radiusSq = s.radius * s.radius;

      for (let r = minR; r <= maxR; r++) {
        const rowOffset = r * this.cols;
        const tileCenterY = r * this.tileSize + this.tileSize * 0.5;
        const dy = tileCenterY - s.y;
        const dySq = dy * dy;

        for (let c = minC; c <= maxC; c++) {
          const idx = rowOffset + c;
          // Already marked actively visible by another source this tick -> O(1) skip!
          if ((prevVisible[idx] & 1) !== 0) continue;

          const tileCenterX = c * this.tileSize + this.tileSize * 0.5;
          const dx = tileCenterX - s.x;
          const distSq = dx * dx + dySq;
          if (distSq <= radiusSq) {
            if (distSq <= immediateProximitySq || !this.losChecker || this.losChecker(s.x, s.y, tileCenterX, tileCenterY)) {
              prevVisible[idx] |= 1;
              if (this.exploredGrid[idx] === 0) {
                this.exploredGrid[idx] = 1;
                changed = true;
              }
            }
          }
        }
      }
    }

    // 3. Reveal 1-tile bordering solid wall rim around every actively visible OPEN tile
    // (never propagates to open tiles or second wall layers behind the first wall)
    if (this.tileBlockedChecker) {
      const isBlocked = this.tileBlockedChecker;
      const cols = this.cols;
      const rows = this.rows;
      for (let r = 0; r < rows; r++) {
        const rowOffset = r * cols;
        for (let c = 0; c < cols; c++) {
          const idx = rowOffset + c;
          if ((prevVisible[idx] & 1) === 0) continue;
          if (isBlocked(c, r)) continue;

          const rMin = r > 0 ? r - 1 : 0;
          const rMax = r < rows - 1 ? r + 1 : rows - 1;
          const cMin = c > 0 ? c - 1 : 0;
          const cMax = c < cols - 1 ? c + 1 : cols - 1;
          for (let nr = rMin; nr <= rMax; nr++) {
            const nRowOffset = nr * cols;
            for (let nc = cMin; nc <= cMax; nc++) {
              if (nc === c && nr === r) continue;
              const nIdx = nRowOffset + nc;
              if ((prevVisible[nIdx] & 5) !== 0) continue;
              if (isBlocked(nc, nr)) {
                prevVisible[nIdx] |= 4;
                if (this.exploredGrid[nIdx] === 0) {
                  this.exploredGrid[nIdx] = 1;
                  changed = true;
                }
              }
            }
          }
        }
      }
    }

    if (canCarveCanvas) {
      this.explorationCtx!.globalCompositeOperation = 'source-over';
    }

    // Collapse bit flags back to 0/1 and detect if active vision footprint changed
    for (let i = 0; i < totalTiles; i++) {
      const v = prevVisible[i];
      const wasVisible = (v & 2) !== 0;
      const isNowVisible = (v & 5) !== 0;
      prevVisible[i] = isNowVisible ? 1 : 0;
      if (wasVisible !== isNowVisible) {
        changed = true;
      }
    }

    if (changed) {
      this.fogVersion++;
    }
  }

  /**
   * Fast O(1) tile fog state lookup for 3D fog texture & minimap rendering (zero raycasting).
   */
  public getTileFogState(col: number, row: number): FogState {
    if (!this.isEnabled) return FogState.VISIBLE;
    if (col < 0 || col >= this.cols || row < 0 || row >= this.rows) {
      return FogState.UNEXPLORED;
    }
    const idx = row * this.cols + col;
    if (this.visibleGrid[idx] === 1) return FogState.VISIBLE;
    if (this.exploredGrid[idx] === 1) return FogState.EXPLORED;
    return FogState.UNEXPLORED;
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
   * Renders the 3-state Fog of War overlay onto the 2D fallback game viewport canvas.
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

    fogCtx.resetTransform?.();
    fogCtx.clearRect(0, 0, canvasWidth, canvasHeight);
    fogCtx.fillStyle = 'rgba(8, 6, 4, 0.58)';
    fogCtx.fillRect(0, 0, canvasWidth, canvasHeight);

    fogCtx.globalCompositeOperation = 'destination-out';
    fogCtx.save();
    fogCtx.scale(dpr, dpr);

    const shakeX = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 4 : 0;
    const shakeY = cameraShake > 0 ? (Math.random() - 0.5) * cameraShake * 4 : 0;
    fogCtx.translate(shakeX, shakeY);
    fogCtx.scale(cameraZoom, cameraZoom);
    fogCtx.translate(-cameraX, -cameraY);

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

      const visionPoly = getVisionPolygon(s.x, s.y, s.radius, 36);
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

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.activeFogCanvas, 0, 0);

    ctx.setTransform(
      dpr * cameraZoom,
      0,
      0,
      dpr * cameraZoom,
      (-cameraX * cameraZoom + shakeX) * dpr,
      (-cameraY * cameraZoom + shakeY) * dpr
    );
    ctx.drawImage(this.explorationCanvas, 0, 0, this.worldWidth, this.worldHeight);
    ctx.restore();
  }

  /**
   * Renders the 3-state Fog of War overlay onto the Minimap in O(cols*rows) with ZERO raycasts.
   * Re-rasterizes the tiny tile ImageData only when `fogVersion` actually changes!
   */
  public renderMinimapFog(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    _scaleX: number,
    _scaleY: number,
    _getVisionPolygon?: (originX: number, originY: number, maxRadius: number, rayCount?: number) => Array<{ x: number; y: number }>
  ): void {
    if (!this.isEnabled) return;
    if (typeof document === 'undefined') return;

    if (!this.minimapFogCanvas || this.minimapFogCanvas.width !== this.cols || this.minimapFogCanvas.height !== this.rows) {
      this.minimapFogCanvas = document.createElement('canvas');
      this.minimapFogCanvas.width = this.cols;
      this.minimapFogCanvas.height = this.rows;
      this.minimapFogCtx = this.minimapFogCanvas.getContext('2d');
      this.minimapFogImageData = this.minimapFogCtx
        ? this.minimapFogCtx.createImageData(this.cols, this.rows)
        : null;
      this.lastMinimapFogVersion = -1;
    }

    if (!this.minimapFogCtx || !this.minimapFogImageData) return;

    if (this.lastMinimapFogVersion !== this.fogVersion) {
      this.lastMinimapFogVersion = this.fogVersion;
      const data = this.minimapFogImageData.data;
      const total = this.cols * this.rows;
      for (let i = 0; i < total; i++) {
        const p = i * 4;
        if (this.visibleGrid[i] === 1) {
          data[p] = 0;
          data[p + 1] = 0;
          data[p + 2] = 0;
          data[p + 3] = 0;
        } else if (this.exploredGrid[i] === 1) {
          data[p] = 8;
          data[p + 1] = 6;
          data[p + 2] = 4;
          data[p + 3] = 152; // ~60% shadow veil
        } else {
          data[p] = 0;
          data[p + 1] = 0;
          data[p + 2] = 0;
          data[p + 3] = 255; // 100% Terra Incognita
        }
      }
      this.minimapFogCtx.putImageData(this.minimapFogImageData, 0, 0);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.minimapFogCanvas, 0, 0, width, height);
    ctx.restore();
  }
}
