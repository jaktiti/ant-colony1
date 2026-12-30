/**
 * Ant Colony - StarCraft II Arcade Sim
 * 60 FPS Canvas RTS Simulation Engine
 * Big Central Empty Zone, Side Burrow Walls with Mucus,
 * Queen 250 Energy Instant Break, Dynamic 5s Resource Spawner,
 * Dual-Mode Harvesters (Cloaked Worker vs Passive +2/3s Siphon)
 */

import {
  Vector2D,
  AntEntity,
  EnemyEntity,
  ResourceNode,
  MapTile,
  BuildingEntity,
  BuildingType,
  Projectile,
  Particle,
  PheromoneBeacon,
  UpgradesState,
  WaveInfo,
  ColonyResources,
  RunStats,
  AntCaste,
  GameMode,
  CTFState,
  MapSizeId,
  MapLayoutId,
  MAP_SIZES,
  MAP_LAYOUTS,
  AntOrder,
  AntOrderType,
  AntCommandMode,
  PendingBuildOrder,
  QueenType,
  QueenUpgradeId,
  TurretUpgradeId,
  ResearchQueueItem,
} from './types';
import { generateOrganicBorderMap } from './mapGenerator';
import { multiplayer } from './multiplayer';
import { DEFAULT_KEYBINDS, GameSettings, loadSettings } from './settings';
import { GameCursorKind, getGameCursorCss, resolveCanvasCursorKind } from './cursors';
import { getUnitsInScreenBox, pickUnitAtScreen, WorldToScreenProjector } from './selection';
import { HARVESTER_CONSTRUCTION_DURATION } from './renderer3d/harvesterAnimation';
import { TURRET_CONSTRUCTION_DURATION } from './renderer3d/turretAnimation';
import { SUPPORT_CONSTRUCTION_DURATION } from './renderer3d/supportBastionAnimation';
import { STORAGE_CONSTRUCTION_DURATION } from './renderer3d/storageDepotAnimation';
import { SOLDIER_CHAMBER_CONSTRUCTION_DURATION } from './renderer3d/soldierChamberAnimation';
import { SPITTER_DEN_CONSTRUCTION_DURATION } from './renderer3d/spitterDenAnimation';
import {
  FOOD_RESOURCE_VARIANTS,
  MUCUS_DIFFUSER_CONSTRUCTION_DURATION,
  TITAN_CHAMBER_CONSTRUCTION_DURATION,
} from './renderer3d/environmentAssetsAnimation';
import { DEFENSE_NEST_CONSTRUCTION_DURATION } from './renderer3d/defenseNestAndLarvaAnimation';
import {
  CASTE_CONFIGS,
  BUILDING_CONFIGS,
  ENEMY_CONFIGS,
  calculateAntDamage,
  calculateAntMaxHp,
  calculateAntRange,
  calculateAntAttackCooldown,
  calculateWorkerHarvestYield,
  calculateFireTitanDamage,
  calculateProjectileDamageAfterArmor,
  calculateAntSpeed,
  calculateIncomingDamage,
  calculateUnitRegenPerSec,
  calculateEnemyEffectiveSpeed,
  calculateQueenEnergyRegen,
  canCasteBreakWall,
  calculateWallBreakDps,
  distanceToTileBox,
  isWithinWallBreakReach,
  STARTING_FOOD,
  QUEEN_MAX_ENERGY,
  generateWaveEnemies,
  canPlaceBuilding,
  canPlaceBuildingOnGrid,
  calculateMaxPopulation,
  isCasteUnlocked,
  calculateTurretStats,
  calculateBuildingRegenPerSec,
  calculateDefenseNestMaxGuards,
  BUILDING_REGEN_UPGRADE_CONFIG,
  DEFENSE_GUARD_UPGRADE_CONFIG,
  QUEEN_UPGRADE_CONFIGS,
  TURRET_UPGRADE_CONFIGS,
  createDefaultUpgrades,
  getUpgradeCost,
  getResearchDuration,
  canQueueResearch,
  DEFENSE_SLOW_UPGRADE_COST,
  WORKER_MAX_CARRY_CAPACITY,
  getStealthUpgradeCost,
  getPassiveUpgradeCost,
  calculateBatchSiphonCost,
  getBuildingAntUpgradeCost,
  BASE_NO_DEPOT_FOOD_CAP,
  HARVESTER_MAX_COUNT,
  HARVESTER_LOCAL_FOOD_CAP,
  HARVESTER_PRODUCTION_MAX_LEVEL,
  getHarvesterProductionMultiplier,
  getHarvesterLocalFoodCap,
  getHarvesterProductionUpgradeCost,
  getHarvesterProductionUpgradeDuration,
  selectSmartForagerDepositTarget,
  STORAGE_DEPOT_MAX_COUNT,
  STORAGE_CARRIER_CAPACITY,
  STORAGE_WORKER_UPGRADE_COSTS,
  STORAGE_MAX_TIER,
  getBuildingDynamicCost,
  getStorageWorkerUpgradeCost,
  calculateStorageDepotMaxWorkers,
  getStorageTierUpgradeCost,
  calculateStorageDepotWaveUpkeep,
  calculateColonyFoodCap,
  SUPPORT_MAX_MITIGATION_LEVEL,
  SUPPORT_LINK_UPGRADE_COSTS,
  SUPPORT_SUPPLIER_CAPACITY,
  SUPPORT_BASE_INTERNAL_FOOD_CAP,
  getSupportMitigationUpgradeCost,
  calculateSupportMitigationRatio,
  getSupportLinkUpgradeCost,
  calculateSupportMaxLinks,
  calculateSupportInternalFoodCap,
  areBuildingsAdjacentOneTile,
  applySupportDamageMitigation,
  HEAVY_SPITTER_MORPH_COST,
  HEAVY_SPITTER_MORPH_DURATION,
  HEAVY_SPITTER_HP_BONUS,
  HEAVY_SPITTER_SPLASH_RADIUS,
  HEAVY_SPITTER_SPLASH_RATIO,
  calculateSpitterStats,
  canMorphSpitterToHeavy,
} from './rules';
import { sound } from './audio';
import {
  findAStarPath,
  calculateContourStep,
  navigateUnitWithAvoidance,
  resolveWallRepulsion,
  isCircleWalkable,
  getWalkableTarget,
  hasLineOfSight,
} from './pathfinding';
import { PlayerLeaderboardEntry } from './types';
import { FogOfWarManager, FogState, DynamicFogTarget, FogTarget, FogVisionSource } from './fogOfWar';
import { HighCraftRenderer, RenderContextState } from './renderer';
import { ThreeWorldRenderer, isWebGL2Supported } from './renderer3d/ThreeWorldRenderer';
import { CameraViewPreset } from './renderer3d/cameraMath';

export { FogOfWarManager, FogState, DynamicFogTarget };
export type { FogTarget, FogVisionSource, CameraViewPreset };

export const MAP_COLS = 42;
export const MAP_ROWS = 32;
export const TILE_SIZE = 60;
export const WORLD_WIDTH = MAP_COLS * TILE_SIZE;  // 2520
export const WORLD_HEIGHT = MAP_ROWS * TILE_SIZE; // 1920
export const CAMERA_BOTTOM_HUD_PADDING = TILE_SIZE * 3.5; // Extra bottom scroll margin so HUD never hides lower map rows

// Central Empty Zone Bounds (no mucus, open foraging field)
export const CENTER_MIN_COL = 10;
export const CENTER_MAX_COL = 31;
export const CENTER_MIN_ROW = 6;
export const CENTER_MAX_ROW = 25;

export const TEAM_BASES: Record<'red' | 'blue' | 'green' | 'purple', { x: number; y: number; name: string }> = {
  red: { x: 360, y: 960, name: 'Ouest (Rouge)' },
  blue: { x: 2160, y: 960, name: 'Est (Bleue)' },
  green: { x: 1260, y: 210, name: 'Nord (Verte)' },
  purple: { x: 1260, y: 1710, name: 'Sud (Violette)' },
};

export function isUnitProductionBuilding(type: BuildingType): boolean {
  return type === 'soldier_chamber' || type === 'spitter_den' || type === 'titan_chamber';
}

export const CONTROL_GROUP_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;
export const MAX_CONTROL_GROUPS = 10;

export function isValidControlGroupSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 0 && slot <= 9;
}

export interface EngineOptions {
  isEndlessMode?: boolean;
  gameMode?: GameMode;
  playerTeam?: 'red' | 'blue' | 'green' | 'purple';
  roomId?: string;
  flagScoreLimit?: number;
  pseudo?: string;
  mapSize?: MapSizeId;
  mapLayout?: MapLayoutId;
  queenType?: QueenType;
  webglContainer?: HTMLElement | null;
}

export interface EngineCallbacks {
  onStateUpdate: (data: {
    resources: ColonyResources;
    wave: WaveInfo;
    selectedAnts: AntEntity[];
    selectedBuilding: BuildingEntity | null;
    buildings: BuildingEntity[];
    upgrades: UpgradesState;
    stats: RunStats;
    queenHp: number;
    maxQueenHp: number;
    queenEnergy: number;
    maxQueenEnergy: number;
    stealthHarvesterCount: number;
    passiveHarvesterCount: number;
    touchMode?: 'action' | 'select' | 'pan';
    buildMode?: BuildingType | null;
    gameMode?: GameMode;
    playerTeam?: 'red' | 'blue' | 'green' | 'purple';
    ctfScores?: Record<string, number>;
    flagCarrierTeam?: string | null;
    pvpQueens?: Array<{ team: string; name: string; hp: number; maxHp: number; isAlive: boolean; isPlayer: boolean }>;
    queenType?: QueenType;
    queenMiningMode?: boolean;
    commandCursor?: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null;
    pendingBuildsCount?: number;
    controlGroups?: Record<number, number>;
    queenResearchQueue?: ResearchQueueItem[];
    supportLinkSourceId?: string | null;
    rallyPointSourceId?: string | null;
    rallyPlacementMode?: 'rally' | 'patrol' | null;
    patrolDraftCount?: number;
    storageDepotCount?: number;
    harvesterCount?: number;
    harvesterBuiltCount?: number;
  }) => void;
  onGameOver: (stats: RunStats) => void;
  onVictory: (stats: RunStats) => void;
}

export class AntColonyEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  // Simulation State
  public isRunning: boolean = false;
  public isPaused: boolean = false;
  private animationFrameId: number | null = null;
  private lastTime: number = 0;
  private hitstopTimer: number = 0;
  private lastFrameDt: number = 1 / 60;
  private gfx: HighCraftRenderer = new HighCraftRenderer();
  private threeRenderer: ThreeWorldRenderer | null = null;
  public is3DEnabled: boolean = false;

  // Camera
  public cameraX: number = 1260 - 640;
  public cameraY: number = 960 - 450;
  public cameraZoom: number = 1.0;
  public viewWidth: number = 1280;
  public viewHeight: number = 800;

  // Input State
  private keysHeld: Set<string> = new Set();
  private mouseX: number = 0;
  private mouseY: number = 0;
  private isMouseDownLeft: boolean = false;
  private isMouseDownMiddle: boolean = false;
  private boxSelectStart: { x: number; y: number; screenX: number; screenY: number } | null = null;
  private hoveredAntId: string | null = null;
  private hoveredBuildingId: string | null = null;
  private currentCanvasCursorKind: GameCursorKind | null = null;
  private middlePanStart: { mouseX: number; mouseY: number; camX: number; camY: number } | null = null;
  private rightDragStart: {
    mouseX: number;
    mouseY: number;
    camX: number;
    camY: number;
    shiftKey: boolean;
    isDragging: boolean;
  } | null = null;
  private lastHotkeyCode: string = '';
  private lastHotkeyTime: number = 0;

  // Touch & Mobile state
  public touchMode: 'action' | 'select' | 'pan' = 'action';
  private touchStartPos: { screenX: number; screenY: number; worldX: number; worldY: number } | null = null;
  private touchStartTime: number = 0;
  private isTouchDragging: boolean = false;
  private touchPanStart: { screenX: number; screenY: number; camX: number; camY: number } | null = null;
  private lastPinchDistance: number | null = null;
  private lastPinchCenter: { x: number; y: number } | null = null;

  // Building Placement & StarCraft II Tactical Command Modes
  public buildMode: BuildingType | null = null;
  public commandCursor: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null = null;
  public supportLinkSourceId: string | null = null;
  public rallyPointSourceId: string | null = null;
  public rallyPlacementMode: 'rally' | 'patrol' | null = null;
  public patrolDraftPoints: Vector2D[] = [];
  public queenMiningMode: boolean = true; // When true, Queen spends 20 energy to instant-smash walls; when false, Queen chips walls with upgraded damage at 0 energy
  public selectedBuilding: BuildingEntity | null = null;
  public pendingBuilds: PendingBuildOrder[] = [];
  public controlGroups: Record<number, string[]> = {};
  public controlGroupBuildings: Record<number, string> = {};
  private activeSubgroupCasteIndex: number = 0;

  // Game Entities
  public ants: AntEntity[] = [];
  public enemies: EnemyEntity[] = [];
  public resources: ResourceNode[] = [];
  public mapTiles: MapTile[] = [];
  public buildings: BuildingEntity[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public beacons: PheromoneBeacon[] = [];

  // Colony Economy (Single Resource: Food)
  public colonyResources: ColonyResources = {
    food: STARTING_FOOD, // Starts with 150 food
    maxFood: BASE_NO_DEPOT_FOOD_CAP,
    larvae: 4,
    maxLarvae: 15,
    population: 0,
    maxPopulation: 15, // Base population; increased by military den buildings up to 100
  };

  public upgrades: UpgradesState = createDefaultUpgrades();
  public queenResearchQueue: ResearchQueueItem[] = [];

  public wave: WaveInfo = {
    waveNumber: 1,
    totalWaves: 10,
    timeRemaining: 45,
    waveDuration: 45,
    incomingWarning: false,
    isWaveActive: false,
    enemyCount: 0,
  };

  public stats: RunStats = {
    score: 0,
    enemiesDefeated: 0,
    antsHatched: 0,
    foodGathered: 0,
    dirtExcavated: 0,
    wavesCleared: 0,
    elapsedTime: 0,
    buildingsConstructed: 0,
  };

  private larvaSpawnTimer: number = 0;
  private resourceSpawnTimer: number = 0; // Spawns resource every 5s in central zone
  private pvpStorageUpkeepTimer: number = 0;
  private uiSyncTimer: number = 0;
  private fogUpdateTimer: number = 0;
  private fogDirty: boolean = true;
  private cameraShake: number = 0;

  // Harvester Specialization Counters (starts at 5 and 10, increasing by 1)
  public stealthHarvesterCount: number = 0;
  public passiveHarvesterCount: number = 0;
  public isEndlessMode: boolean = false;

  // Multiplayer & Game Mode
  public gameMode: GameMode = 'waves';
  public playerTeam: 'red' | 'blue' | 'green' | 'purple' = 'red';
  public roomId: string | null = null;
  public playerPseudo: string = 'Fourmi-Alpha';
  // Map configuration (Square 28x28, 36x36, 44x44)
  public mapSize: MapSizeId = 'medium';
  public mapLayout: MapLayoutId = 'random';
  public queenType: QueenType = 'standard';
  public mapCols: number = 36;
  public mapRows: number = 36;
  public worldWidth: number = 36 * TILE_SIZE;
  public worldHeight: number = 36 * TILE_SIZE;
  public centerMinCol: number = 11;
  public centerMaxCol: number = 24;
  public centerMinRow: number = 11;
  public centerMaxRow: number = 24;

  public ctfState: CTFState = {
    flagPos: { x: 36 * TILE_SIZE / 2, y: 36 * TILE_SIZE / 2 },
    flagCarrierId: null,
    flagCarrierTeam: null,
    scores: { red: 0, blue: 0, green: 0, purple: 0 },
    scoreLimit: 3,
  };
  public pvpQueens: Array<{ team: 'red' | 'blue' | 'green' | 'purple'; id: string; name: string; hp: number; maxHp: number; isAlive: boolean; isPlayer: boolean }> = [];
  public fogManager: FogOfWarManager;
  public get isFogOfWarEnabled(): boolean {
    return this.fogManager ? this.fogManager.isEnabled : true;
  }
  public set isFogOfWarEnabled(enabled: boolean) {
    if (this.fogManager) {
      this.fogManager.isEnabled = enabled;
      if (enabled) {
        this.fogDirty = true;
        this.fogManager.invalidateExplorationCache();
      }
    }
  }
  public settings: GameSettings = loadSettings();
  public isShiftActive: boolean = false; // Shift order queue mode (keyboard Shift or mobile HUD toggle)

  public applySettings(next: GameSettings, options?: { syncFogOfWar?: boolean }) {
    this.settings = {
      ...next,
      keybinds: { ...next.keybinds },
    };
    if (options?.syncFogOfWar && this.fogManager) {
      this.fogManager.isEnabled = next.fogOfWarDefault;
    }
    if (this.threeRenderer) {
      this.threeRenderer.setCameraViewPreset(next.cameraPreset);
      this.threeRenderer.applyGraphicsSettings({
        renderScale: next.renderScale,
        resolution: next.resolution,
        shadows: next.shadows,
      });
    }
    this.syncUIState();
  }

  public toggleShiftQueue(active?: boolean): boolean {
    this.isShiftActive = active !== undefined ? active : !this.isShiftActive;
    return this.isShiftActive;
  }
  private lastClickTime: number = 0;
  private lastClickedAntId: string | null = null;
  private lastTapAntTime: number = 0;
  private lastTapAntId: string | null = null;
  private peerSyncTimer: number = 0;
  private unbindPeerListeners: (() => void) | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    options?: EngineOptions
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: Boolean(options?.webglContainer) })!;
    this.callbacks = callbacks;
    this.isEndlessMode = options?.isEndlessMode ?? false;
    this.gameMode = options?.gameMode ?? 'waves';
    this.playerTeam = options?.playerTeam ?? 'red';
    this.roomId = options?.roomId ?? null;
    this.playerPseudo = options?.pseudo ?? 'Fourmi-Alpha';

    this.mapSize = options?.mapSize ?? 'medium';
    this.mapLayout = options?.mapLayout ?? 'random';
    this.queenType = options?.queenType ?? 'standard';

    const sizeConfig = MAP_SIZES[this.mapSize] || MAP_SIZES.medium;
    this.mapCols = sizeConfig.gridSize;
    this.mapRows = sizeConfig.gridSize;
    this.worldWidth = sizeConfig.worldSize;
    this.worldHeight = sizeConfig.worldSize;

    // Classic RTS 3-State Fog of War Manager
    this.fogManager = new FogOfWarManager(this.mapCols, this.mapRows, this.worldWidth, this.worldHeight, TILE_SIZE);
    this.fogManager.isEnabled = this.settings.fogOfWarDefault;
    this.fogManager.setLineOfSightChecker((x1, y1, x2, y2) => this.hasVisionLineOfSight(x1, y1, x2, y2));
    this.fogManager.setTileBlockedChecker((col, row) => {
      const tile = this.getTile(col, row);
      return !tile || tile.blocked;
    });

    // Enforce user strict condition: "la seule condition c'est qu'il y ait une zone vide au centre"
    const halfGrid = Math.floor(this.mapCols / 2);
    const centerSpan = Math.floor(this.mapCols * 0.19);
    this.centerMinCol = halfGrid - centerSpan;
    this.centerMaxCol = halfGrid + centerSpan;
    this.centerMinRow = halfGrid - centerSpan;
    this.centerMaxRow = halfGrid + centerSpan;

    this.ctfState.flagPos = { x: this.worldWidth / 2, y: this.worldHeight / 2 };
    this.cameraX = (this.worldWidth / 2) - 640;
    this.cameraY = (this.worldHeight / 2) - 450;

    if (options?.flagScoreLimit) {
      this.ctfState.scoreLimit = options.flagScoreLimit;
    }

    if (this.isEndlessMode) {
      this.wave.isEndlessMode = true;
      this.wave.totalWaves = 999;
    }

    this.handleResize();
    this.initMap();
    this.initColony();

    if (options?.webglContainer && isWebGL2Supported()) {
      try {
        this.threeRenderer = new ThreeWorldRenderer(
          options.webglContainer,
          this.worldWidth,
          this.worldHeight,
          this.mapCols,
          this.mapRows
        );
        this.is3DEnabled = true;
        this.threeRenderer.resize(this.viewWidth, this.viewHeight);
        this.threeRenderer.setCameraViewPreset(this.settings.cameraPreset);
        this.threeRenderer.applyGraphicsSettings({
          renderScale: this.settings.renderScale,
          resolution: this.settings.resolution,
          shadows: this.settings.shadows,
        });
        this.threeRenderer.updateCameraImmediate(
          this.cameraX,
          this.cameraY,
          this.cameraZoom,
          this.viewWidth,
          this.viewHeight
        );
      } catch {
        this.threeRenderer = null;
        this.is3DEnabled = false;
      }
    }

    this.bindEvents();
    this.setupMultiplayerSync();
  }

  public getTeamBase(team: 'red' | 'blue' | 'green' | 'purple'): { x: number; y: number; name: string } {
    const midX = this.worldWidth / 2;
    const midY = this.worldHeight / 2;
    const offsetFromEdge = Math.round(this.mapCols * 0.12) * TILE_SIZE + TILE_SIZE / 2;

    switch (team) {
      case 'red':
        return { x: offsetFromEdge, y: midY, name: 'Ouest (Rouge)' };
      case 'blue':
        return { x: this.worldWidth - offsetFromEdge, y: midY, name: 'Est (Bleue)' };
      case 'green':
        return { x: midX, y: offsetFromEdge, name: 'Nord (Verte)' };
      case 'purple':
        return { x: midX, y: this.worldHeight - offsetFromEdge, name: 'Sud (Violette)' };
    }
  }

  public handleResize() {
    if (typeof window === 'undefined') {
      this.viewWidth = 1280;
      this.viewHeight = 800;
      return;
    }
    // In 3D mode the 2D canvas is a lightweight tactical overlay (bars/marquee); cap DPR at 1.5 for crisp Windows HiDPI speed
    const maxOverlayDpr = this.threeRenderer ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxOverlayDpr);
    const rect = this.canvas.getBoundingClientRect();
    this.viewWidth = rect.width || window.innerWidth;
    this.viewHeight = rect.height || window.innerHeight;

    this.canvas.width = Math.round(this.viewWidth * dpr);
    this.canvas.height = Math.round(this.viewHeight * dpr);
    this.ctx.resetTransform?.();
    this.ctx.scale(dpr, dpr);
    if (this.threeRenderer) {
      this.threeRenderer.resize(this.viewWidth, this.viewHeight);
      this.threeRenderer.updateCameraImmediate(
        this.cameraX,
        this.cameraY,
        this.cameraZoom,
        this.viewWidth,
        this.viewHeight
      );
    }
  }

  /**
   * Initializes Map using the organic contiguous-border generator:
   * - Strictly square dimensions (28x28, 36x36, 44x44, 65x65)
   * - Minimum 7 solid wall blocks from every border (zero detached islands)
   * - Non-linear organic cavern boundaries attached continuously to outer edges
   * - Guaranteed empty cleared center zone (no mucus, no walls)
   */
  public initMap() {
    this.mapTiles = [];
    this.resources = [];
    this.buildings = [];
    this.pendingBuilds = [];

    this.mapTiles = generateOrganicBorderMap({
      cols: this.mapCols,
      rows: this.mapRows,
      tileSize: TILE_SIZE,
      centerMinCol: this.centerMinCol,
      centerMaxCol: this.centerMaxCol,
      centerMinRow: this.centerMinRow,
      centerMaxRow: this.centerMaxRow,
    });

    // Dynamic initial central resources (5 for small, 7 for medium, 9 for large, 14 for colossal 65x65)
    const initialResources = this.mapSize === 'small' ? 5 : this.mapSize === 'colossal' ? 14 : this.mapSize === 'large' ? 9 : 7;
    for (let i = 0; i < initialResources; i++) {
      this.spawnRandomCentralResource();
    }

    // Reset Fog of War for new map grid
    if (this.fogManager) {
      this.fogManager.init(this.mapCols, this.mapRows, this.worldWidth, this.worldHeight, TILE_SIZE);
      this.fogManager.setLineOfSightChecker((x1, y1, x2, y2) => this.hasVisionLineOfSight(x1, y1, x2, y2));
      this.fogManager.setTileBlockedChecker((col, row) => {
        const tile = this.getTile(col, row);
        return !tile || tile.blocked;
      });
    }

    this.centerOn(this.worldWidth / 2, this.worldHeight / 2);
  }

  /**
   * Spawns a random resource point in the central open zone (max 200 amount, max 20 nodes total)
   */
  public spawnRandomCentralResource(): boolean {
    if (this.resources.length >= 20) return false;

    const col = this.centerMinCol + 1 + Math.floor(Math.random() * (this.centerMaxCol - this.centerMinCol - 1));
    const row = this.centerMinRow + 1 + Math.floor(Math.random() * (this.centerMaxRow - this.centerMinRow - 1));

    const x = col * TILE_SIZE + TILE_SIZE * 0.2 + Math.random() * (TILE_SIZE * 0.6);
    const y = row * TILE_SIZE + TILE_SIZE * 0.2 + Math.random() * (TILE_SIZE * 0.6);

    const visualStyle =
      FOOD_RESOURCE_VARIANTS[Math.floor(Math.random() * FOOD_RESOURCE_VARIANTS.length)];

    this.resources.push({
      id: `res_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'food',
      visualStyle,
      x,
      y,
      amount: 200,
      maxAmount: 200,
      radius: 20,
    });
    return true;
  }

  public getTile(col: number, row: number): MapTile | null {
    if (col < 0 || col >= this.mapCols || row < 0 || row >= this.mapRows) return null;
    return this.mapTiles[row * this.mapCols + col] || null;
  }

  public getTileAtWorld(x: number, y: number): MapTile | null {
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    return this.getTile(col, row);
  }

  /**
   * Accurate AABB bounding-box check: prioritizes exact tile footprint first so adjacent buildings
   * (e.g., dense Forager Nest grids) never steal clicks from each other, then falls back to nearest padded center.
   */
  public getBuildingAtWorld(worldX: number, worldY: number, padding: number = 18): BuildingEntity | null {
    // Pass 1: Exact footprint match (zero overlap between adjacent tiles)
    for (const b of this.buildings) {
      const left = b.gridX * TILE_SIZE;
      const right = (b.gridX + b.tileWidth) * TILE_SIZE;
      const top = b.gridY * TILE_SIZE;
      const bottom = (b.gridY + b.tileHeight) * TILE_SIZE;
      if (worldX >= left && worldX <= right && worldY >= top && worldY <= bottom) {
        return b;
      }
    }

    // Pass 2: Generous touch/click padding fallback choosing the CLOSEST building center
    let closest: BuildingEntity | null = null;
    let closestDistSq = Infinity;
    for (const b of this.buildings) {
      const left = b.gridX * TILE_SIZE - padding;
      const right = (b.gridX + b.tileWidth) * TILE_SIZE + padding;
      const top = b.gridY * TILE_SIZE - padding;
      const bottom = (b.gridY + b.tileHeight) * TILE_SIZE + padding;
      if (worldX >= left && worldX <= right && worldY >= top && worldY <= bottom) {
        const dx = b.worldX - worldX;
        const dy = b.worldY - worldY;
        const distSq = dx * dx + dy * dy;
        if (distSq < closestDistSq) {
          closestDistSq = distSq;
          closest = b;
        }
      }
    }
    return closest;
  }

  /**
   * Finds a random cleared spawn position strictly in the central zone without mucus
   * ("le spawn de la reine dans la base c'est non, le spawn c'est dans la zone sans mucus")
   */
  public getRandomClearedSpawnPos(excludePos?: { x: number; y: number }, minDistance: number = 220): { x: number; y: number } {
    const candidates = this.mapTiles.filter((t) => {
      if (t.blocked || t.hasMucus || t.type !== 'cleared') return false;
      const inCenter =
        t.col >= this.centerMinCol &&
        t.col <= this.centerMaxCol &&
        t.row >= this.centerMinRow &&
        t.row <= this.centerMaxRow;
      if (!inCenter) return false;

      if (excludePos) {
        const tx = t.x + TILE_SIZE / 2;
        const ty = t.y + TILE_SIZE / 2;
        const dist = Math.hypot(tx - excludePos.x, ty - excludePos.y);
        if (dist < minDistance) return false;
      }
      return true;
    });

    if (candidates.length > 0) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      return {
        x: chosen.x + TILE_SIZE * 0.25 + Math.random() * (TILE_SIZE * 0.5),
        y: chosen.y + TILE_SIZE * 0.25 + Math.random() * (TILE_SIZE * 0.5),
      };
    }

    // Fallback: any cleared tile without mucus
    const allCleared = this.mapTiles.filter((t) => !t.blocked && !t.hasMucus);
    if (allCleared.length > 0) {
      const chosen = allCleared[Math.floor(Math.random() * allCleared.length)];
      return {
        x: chosen.x + TILE_SIZE / 2,
        y: chosen.y + TILE_SIZE / 2,
      };
    }

    return {
      x: this.worldWidth / 2,
      y: this.worldHeight / 2,
    };
  }

  /**
   * Handles building destruction when attacked by enemies
   */
  public destroyBuilding(b: BuildingEntity) {
    const idx = this.buildings.findIndex((bld) => bld.id === b.id);
    if (idx !== -1) {
      this.buildings.splice(idx, 1);
    }
    if (this.selectedBuilding?.id === b.id) {
      this.selectedBuilding = null;
    }
    if (this.supportLinkSourceId === b.id) {
      this.supportLinkSourceId = null;
    }
    if (this.rallyPointSourceId === b.id) {
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    // Remove destroyed building from any Support Bastion links
    for (const other of this.buildings) {
      if (other.linkedBuildingIds && other.linkedBuildingIds.length > 0) {
        other.linkedBuildingIds = other.linkedBuildingIds.filter((id) => id !== b.id);
      }
    }
    // Free or handle workers/guards assigned to this building
    const isDestroyedHarvester = b.type === 'harvester';
    const hasRemainingForagerNest =
      isDestroyedHarvester &&
      this.buildings.some(
        (other) =>
          other.type === 'harvester' &&
          other.hp > 0 &&
          (!b.team || !other.team || other.team === b.team)
      );

    for (let i = this.ants.length - 1; i >= 0; i--) {
      const ant = this.ants[i];
      if (ant.assignedBuildingId === b.id) {
        if (ant.workerRole === 'storage_carrier' || ant.workerRole === 'support_supplier') {
          this.ants.splice(i, 1);
          continue;
        }
        if (isDestroyedHarvester && ant.caste === 'worker') {
          ant.workerActionTimer = 0;
          ant.isCloaked = false;
          // If carrying food AND another alive friendly Forager Nest exists, keep assignedBuildingId
          // pointing to the destroyed nest so updateAnts routes her to deposit once and then die.
          // Otherwise (empty or no remaining Forager Nest), die immediately even if carrying food.
          if (ant.carryingAmount > 0 && hasRemainingForagerNest) {
            ant.hasManualOrder = false;
            ant.depositTargetBuildingId = undefined;
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
          } else {
            this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
            this.ants.splice(i, 1);
          }
          continue;
        }
        ant.assignedBuildingId = undefined;
        ant.state = 'idle';
        ant.isCloaked = false;
        if (ant.caste === 'temp_guard') {
          ant.tempLifetime = 15;
        }
      } else if (
        isDestroyedHarvester &&
        !hasRemainingForagerNest &&
        ant.caste === 'worker' &&
        ant.assignedBuildingId &&
        ant.workerRole !== 'storage_carrier' &&
        ant.workerRole !== 'support_supplier' &&
        (!b.team || !ant.team || ant.team === b.team)
      ) {
        // Last friendly Forager Nest just died: any already-orphaned forager worker carrying food
        // en route to it also perishes immediately!
        const hasOwnHome = this.buildings.some((other) => other.id === ant.assignedBuildingId && other.hp > 0);
        if (!hasOwnHome) {
          this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
          this.ants.splice(i, 1);
        }
      }
    }
    // Retarget enemies targeting this building
    for (const enemy of this.enemies) {
      if (enemy.targetBuildingId === b.id) {
        enemy.targetBuildingId = null;
        enemy.spottedTargetType = null;
      }
    }
    this.spawnParticleBurst(b.worldX, b.worldY, '#f97316', 22);
    sound.playDeath(false);
    this.cameraShake = 4;
    this.updateColonyPopulation();
    this.syncUIState();
  }

  /**
   * Centralized damage application for buildings: applies active linked adjacent Support Bastion
   * damage reduction (consuming internal food reserve) before subtracting HP.
   */
  public applyDamageToBuilding(
    building: BuildingEntity,
    rawDamage: number
  ): { finalDamage: number; blockedDamage: number; shieldBuildingId: string | null } {
    if (building.hp <= 0 || rawDamage <= 0) {
      return { finalDamage: 0, blockedDamage: 0, shieldBuildingId: null };
    }

    const activeSupport = this.buildings.find(
      (sb) =>
        sb.type === 'support_bastion' &&
        sb.hp > 0 &&
        !sb.isConstructing &&
        sb.id !== building.id &&
        (!sb.team || !building.team || sb.team === building.team) &&
        (sb.internalFood || 0) > 0 &&
        Boolean(sb.linkedBuildingIds?.includes(building.id)) &&
        areBuildingsAdjacentOneTile(sb, building)
    );

    let finalDamage = rawDamage;
    let blockedDamage = 0;
    let shieldBuildingId: string | null = null;

    if (activeSupport) {
      const result = applySupportDamageMitigation(rawDamage, activeSupport);
      finalDamage = result.finalDamage;
      blockedDamage = result.blockedDamage;
      activeSupport.internalFood = result.remainingInternalFood;
      if (blockedDamage > 0) {
        const nowSec = performance.now() / 1000;
        activeSupport.lastSupportAbsorbTime = nowSec;
        activeSupport.lastSupportAbsorbTargetId = building.id;
        building.lastSupportProtectedTime = nowSec;
        shieldBuildingId = activeSupport.id;
        this.spawnParticleBurst(building.worldX, building.worldY, '#fbbf24', 6);
        this.spawnParticleBurst(activeSupport.worldX, activeSupport.worldY, '#f59e0b', 5);
      }
    }

    if (finalDamage > 0) {
      building.hp -= finalDamage;
      this.spawnParticleBurst(building.worldX, building.worldY, '#ef4444', 6);
    }

    if (building.hp <= 0) {
      this.destroyBuilding(building);
    }

    return { finalDamage, blockedDamage, shieldBuildingId };
  }

  /**
   * Immediately synchronizes state with React HUD without waiting for throttled frame counter
   */
  /**
   * Immediately synchronizes state with React HUD without waiting for throttled frame counter
   */
  public syncUIState() {
    const queen = this.ants.find((a) => a.caste === 'queen' && a.team === this.playerTeam) || this.ants.find((a) => a.caste === 'queen');
    this.updateColonyPopulation();
    this.callbacks.onStateUpdate({
      resources: { ...this.colonyResources },
      wave: {
        ...this.wave,
        enemyCount: this.enemies.length,
        isEndlessMode: this.isEndlessMode,
      },
      selectedAnts: this.ants.filter((a) => a.selected),
      selectedBuilding: this.selectedBuilding
        ? {
            ...this.selectedBuilding,
            linkedBuildingIds: this.selectedBuilding.linkedBuildingIds
              ? [...this.selectedBuilding.linkedBuildingIds]
              : undefined,
            rallyPoint: this.selectedBuilding.rallyPoint
              ? { ...this.selectedBuilding.rallyPoint }
              : null,
            patrolRallyPoints: this.selectedBuilding.patrolRallyPoints
              ? this.selectedBuilding.patrolRallyPoints.map((pt) => ({ ...pt }))
              : [],
            researchQueue: this.selectedBuilding.researchQueue
              ? this.selectedBuilding.researchQueue.map((r) => ({ ...r }))
              : [],
          }
        : null,
      buildings: [...this.buildings],
      upgrades: { ...this.upgrades },
      stats: { ...this.stats },
      queenHp: queen?.hp || 0,
      maxQueenHp: queen?.maxHp || 800,
      queenEnergy: Math.round(queen?.energy || 0),
      maxQueenEnergy: QUEEN_MAX_ENERGY,
      stealthHarvesterCount: this.stealthHarvesterCount,
      passiveHarvesterCount: this.passiveHarvesterCount,
      touchMode: this.touchMode,
      buildMode: this.buildMode,
      gameMode: this.gameMode,
      playerTeam: this.playerTeam,
      ctfScores: { ...this.ctfState.scores },
      flagCarrierTeam: this.ctfState.flagCarrierTeam,
      pvpQueens: this.pvpQueens.map((q) => {
        const found = this.ants.find((a) => a.id === q.id);
        return {
          ...q,
          hp: found ? found.hp : 0,
          isAlive: found ? found.hp > 0 : false,
        };
      }),
      queenType: this.queenType,
      queenMiningMode: this.queenMiningMode,
      commandCursor: this.commandCursor,
      pendingBuildsCount: this.pendingBuilds.length,
      controlGroups: this.getControlGroupCounts(),
      queenResearchQueue: this.queenResearchQueue.map((r) => ({ ...r })),
      supportLinkSourceId: this.supportLinkSourceId,
      rallyPointSourceId: this.rallyPointSourceId,
      rallyPlacementMode: this.rallyPlacementMode,
      patrolDraftCount: this.patrolDraftPoints.length,
      storageDepotCount: this.getPlayerStorageDepotCount(true),
      harvesterCount: this.getPlayerHarvesterCount(true),
      harvesterBuiltCount: this.getPlayerHarvesterCount(false),
    });
  }

  private initColony() {
    this.ants = [];
    this.enemies = [];
    this.pvpQueens = [];

    // Spawn Queen randomly in the central open zone without mucus ("le spawn de la reine dans la base c'est non, le spawn c'est dans la zone sans mucus")
    const queenSpawn = this.getRandomClearedSpawnPos();
    const spawnX = queenSpawn.x;
    const spawnY = queenSpawn.y;

    const isFireQueen = this.queenType === 'fire';
    const queen: AntEntity = {
      id: `ant_queen_${this.playerTeam}`,
      caste: 'queen',
      team: this.playerTeam,
      queenType: this.queenType,
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: CASTE_CONFIGS.queen.radius,
      angle: 0,
      speed: CASTE_CONFIGS.queen.speed,
      maxHp: CASTE_CONFIGS.queen.maxHp,
      hp: CASTE_CONFIGS.queen.maxHp,
      damage: isFireQueen ? 35 : CASTE_CONFIGS.queen.damage,
      range: CASTE_CONFIGS.queen.range,
      attackCooldown: CASTE_CONFIGS.queen.attackCooldown,
      lastAttackTime: 0,
      state: 'idle',
      targetPos: null,
      targetEntityId: null,
      targetTileKey: null,
      carryingType: null,
      carryingAmount: 0,
      selected: true,
      legPhase: 0,
      hitFlashTimer: 0,
      energy: QUEEN_MAX_ENERGY,
      maxEnergy: QUEEN_MAX_ENERGY,
    };
    this.ants.push(queen);

    this.pvpQueens.push({
      team: this.playerTeam,
      id: queen.id,
      name: this.playerPseudo,
      hp: queen.hp,
      maxHp: queen.maxHp,
      isAlive: true,
      isPlayer: true,
    });

    // In PvP or CTF mode: spawn opposing rival queen randomly in non-mucus zone
    if (this.gameMode === 'pvp' || this.gameMode === 'ctf') {
      const opposingTeam: 'red' | 'blue' | 'green' | 'purple' =
        this.playerTeam === 'red' ? 'blue' : 'red';
      const oppSpawn = this.getRandomClearedSpawnPos(queenSpawn, 240);

      const rivalQueen: AntEntity = {
        id: `ant_queen_${opposingTeam}`,
        caste: 'queen',
        team: opposingTeam,
        x: oppSpawn.x,
        y: oppSpawn.y,
        vx: 0,
        vy: 0,
        radius: CASTE_CONFIGS.queen.radius,
        angle: Math.PI,
        speed: CASTE_CONFIGS.queen.speed,
        maxHp: CASTE_CONFIGS.queen.maxHp,
        hp: CASTE_CONFIGS.queen.maxHp,
        damage: CASTE_CONFIGS.queen.damage,
        range: CASTE_CONFIGS.queen.range,
        attackCooldown: CASTE_CONFIGS.queen.attackCooldown,
        lastAttackTime: 0,
        state: 'idle',
        targetPos: null,
        targetEntityId: null,
        targetTileKey: null,
        carryingType: null,
        carryingAmount: 0,
        selected: false,
        legPhase: 0,
        hitFlashTimer: 0,
        energy: QUEEN_MAX_ENERGY,
        maxEnergy: QUEEN_MAX_ENERGY,
      };
      this.ants.push(rivalQueen);

      this.pvpQueens.push({
        team: opposingTeam,
        id: rivalQueen.id,
        name: `Reine ${opposingTeam.toUpperCase()}`,
        hp: rivalQueen.hp,
        maxHp: rivalQueen.maxHp,
        isAlive: true,
        isPlayer: false,
      });

      // Spawn 2 rival guards for defense near rival queen
      const guard1 = this.createAnt('soldier', oppSpawn.x - 30, oppSpawn.y - 30, { team: opposingTeam });
      const guard2 = this.createAnt('soldier', oppSpawn.x + 30, oppSpawn.y + 30, { team: opposingTeam });
      this.ants.push(guard1, guard2);
    }

    if (this.gameMode === 'ctf') {
      this.ctfState.flagPos = { x: this.worldWidth / 2, y: this.worldHeight / 2 };
      this.ctfState.flagCarrierId = null;
      this.ctfState.flagCarrierTeam = null;
    }

    // Center camera on player's queen
    this.centerOn(spawnX, spawnY);
    this.updateColonyPopulation();

    // Initial Fog of War discovery around starting Queen and colony
    if (this.fogManager) {
      this.fogManager.update(
        this.getPlayerVisionSources(),
        (ox, oy, r, rays) => this.getVisionPolygon(ox, oy, r, rays)
      );
    }
  }

  public createAnt(
    caste: AntCaste,
    x: number,
    y: number,
    options?: {
      assignedBuildingId?: string;
      isTemporary?: boolean;
      tempLifetime?: number;
      isCloaked?: boolean;
      team?: 'red' | 'blue' | 'green' | 'purple';
      workerRole?: 'forager' | 'storage_carrier' | 'support_supplier';
    }
  ): AntEntity {
    const config = CASTE_CONFIGS[caste];
    const isFireTitan = caste === 'titan' && this.queenType === 'fire';
    const maxHp = calculateAntMaxHp(caste, this.upgrades, this.queenType);
    const range = calculateAntRange(caste, this.upgrades, this.queenType);
    const attackCooldown = calculateAntAttackCooldown(caste, this.upgrades, this.queenType);
    const damage = isFireTitan ? calculateFireTitanDamage(this.upgrades) : calculateAntDamage(caste, this.upgrades);
    return {
      id: `ant_${caste}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      caste,
      team: options?.team ?? this.playerTeam,
      queenType: this.queenType,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: config.radius,
      angle: Math.random() * Math.PI * 2,
      speed: calculateAntSpeed(caste, this.upgrades),
      maxHp,
      hp: maxHp,
      damage,
      range,
      attackCooldown,
      lastAttackTime: 0,
      state: 'idle',
      targetPos: null,
      targetEntityId: null,
      targetTileKey: null,
      carryingType: null,
      carryingAmount: 0,
      selected: false,
      legPhase: 0,
      hitFlashTimer: 0,
      assignedBuildingId: options?.assignedBuildingId,
      isTemporary: options?.isTemporary,
      tempLifetime: options?.tempLifetime,
      isCloaked: options?.isCloaked,
      workerRole: options?.workerRole,
      spitterForm: caste === 'spitter' ? 'base' : undefined,
      isMorphing: false,
      morphTimer: 0,
      morphDuration: 0,
      lastMorphCompleteTime: 0,
    };
  }

  public getPlayerStorageDepotCount(includePending: boolean = true): number {
    const builtCount = this.buildings.filter(
      (b) => b.type === 'storage_depot' && b.hp > 0 && (!b.team || b.team === this.playerTeam)
    ).length;
    if (!includePending) return builtCount;
    const pendingCount = this.pendingBuilds.filter((pb) => pb.type === 'storage_depot').length;
    return builtCount + pendingCount;
  }

  public getPlayerHarvesterCount(includePending: boolean = true): number {
    const builtCount = this.buildings.filter(
      (b) => b.type === 'harvester' && b.hp > 0 && (!b.team || b.team === this.playerTeam)
    ).length;
    if (!includePending) return builtCount;
    const pendingCount = this.pendingBuilds.filter((pb) => pb.type === 'harvester').length;
    return builtCount + pendingCount;
  }

  public getDynamicBuildCost(type: BuildingType): number {
    return getBuildingDynamicCost(type, this.getPlayerStorageDepotCount(true));
  }

  public hasActiveStorageDepot(team?: string): boolean {
    return this.buildings.some(
      (b) => b.type === 'storage_depot' && b.hp > 0 && (!team || !b.team || b.team === team)
    );
  }

  /**
   * Adds food to the colony respecting the current active storage cap (without destroying existing surplus).
   */
  public addColonyFood(
    amount: number,
    options?: { bypassCap?: boolean; countGathered?: boolean }
  ): number {
    if (amount <= 0) return 0;
    const cap = calculateColonyFoodCap(this.buildings, this.playerTeam);
    this.colonyResources.maxFood = cap;

    let added = amount;
    if (!options?.bypassCap) {
      const headroom = Math.max(0, cap - this.colonyResources.food);
      added = Math.min(amount, headroom);
    }

    if (added > 0) {
      this.colonyResources.food += added;
      if (options?.countGathered !== false) {
        this.stats.foodGathered += added;
      }
    }
    return added;
  }

  /**
   * Processes per-wave food upkeep for Storage Depots upgraded to Tiers 5–7 (100/200/300 N).
   * If food is insufficient, the depot pauses its high-tier cap and temporarily falls back to Tier 4 (10 000 N)
   * without losing upgrades or destroying stored food.
   */
  public processStorageDepotWaveUpkeep(): { totalPaid: number; pausedCount: number; restoredCount: number } {
    let totalPaid = 0;
    let pausedCount = 0;
    let restoredCount = 0;

    for (const b of this.buildings) {
      if (b.type !== 'storage_depot' || b.hp <= 0) continue;
      if (b.team && b.team !== this.playerTeam) continue;

      const upkeep = calculateStorageDepotWaveUpkeep(b);
      if (upkeep <= 0) {
        b.storageUpkeepPaused = false;
        continue;
      }

      if (this.colonyResources.food >= upkeep) {
        this.colonyResources.food -= upkeep;
        totalPaid += upkeep;
        if (b.storageUpkeepPaused) {
          restoredCount++;
        }
        b.storageUpkeepPaused = false;
      } else {
        b.storageUpkeepPaused = true;
        pausedCount++;
      }
    }

    this.colonyResources.maxFood = calculateColonyFoodCap(this.buildings, this.playerTeam);
    if (totalPaid > 0 || pausedCount > 0 || restoredCount > 0) {
      this.syncUIState();
    }
    return { totalPaid, pausedCount, restoredCount };
  }

  public updateColonyPopulation() {
    this.colonyResources.maxPopulation = calculateMaxPopulation(this.buildings);
    this.colonyResources.maxFood = calculateColonyFoodCap(this.buildings, this.playerTeam);
    const activeAnts = this.ants.filter(
      (a) =>
        a.caste !== 'queen' &&
        !a.isTemporary &&
        a.workerRole !== 'storage_carrier' &&
        a.workerRole !== 'support_supplier'
    ).length;
    const reservedTitans = this.buildings.filter((b) => b.type === 'titan_chamber' && b.isProducingTitan).length;
    this.colonyResources.population = activeAnts + reservedTitans;
  }

  public setBuildMode(type: BuildingType | null) {
    this.buildMode = type;
    if (type) {
      this.commandCursor = null;
      this.supportLinkSourceId = null;
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    this.refreshCanvasCursor();
    this.syncUIState();
  }

  public setCommandCursor(mode: 'attack_move' | 'patrol' | 'move' | 'break_wall' | null) {
    this.commandCursor = this.commandCursor === mode ? null : mode;
    if (this.commandCursor) {
      this.buildMode = null;
      this.supportLinkSourceId = null;
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    this.refreshCanvasCursor();
    this.syncUIState();
  }

  public toggleQueenMiningMode(): boolean {
    this.queenMiningMode = !this.queenMiningMode;
    sound.playSelect();
    this.syncUIState();
    return this.queenMiningMode;
  }

  private getPlayerQueen(): AntEntity | null {
    return (
      this.ants.find((a) => a.caste === 'queen' && (!a.team || a.team === this.playerTeam) && a.hp > 0) ||
      this.ants.find((a) => a.caste === 'queen' && a.hp > 0) ||
      null
    );
  }

  /**
   * Checks if a proposed building footprint overlaps any queued pending Queen build blueprint
   */
  private overlapsPendingBuild(col: number, row: number, tileWidth: number, tileHeight: number): boolean {
    for (const pb of this.pendingBuilds) {
      const overlapsX = col < pb.col + pb.tileWidth && col + tileWidth > pb.col;
      const overlapsY = row < pb.row + pb.tileHeight && row + tileHeight > pb.row;
      if (overlapsX && overlapsY) return true;
    }
    return false;
  }

  /**
   * Player-initiated building placement: reserves food, creates a construction blueprint,
   * and commands the Queen to walk to the site and construct the building on arrival!
   */
  public orderQueenToBuild(type: BuildingType, col: number, row: number, keepBuildMode: boolean = false): boolean {
    const config = BUILDING_CONFIGS[type];
    if (!config) return false;

    const queen = this.getPlayerQueen();
    if (!queen) {
      sound.playAlert();
      return false;
    }

    const existingStorageCount = this.getPlayerStorageDepotCount(true);
    const existingHarvesterCount = this.getPlayerHarvesterCount(true);
    const effectiveCost = getBuildingDynamicCost(type, existingStorageCount);

    const check = canPlaceBuildingOnGrid(
      type,
      col,
      row,
      this.colonyResources,
      (c, r) => this.getTile(c, r),
      this.buildings,
      { existingStorageCount, existingHarvesterCount }
    );
    if (!check.canPlace || this.overlapsPendingBuild(col, row, config.tileWidth, config.tileHeight)) {
      sound.playAlert();
      return false;
    }

    // Reserve food immediately so queued blueprints never overspend
    this.colonyResources.food -= effectiveCost;

    const { tileWidth, tileHeight } = config;
    const worldX = (col + tileWidth / 2) * TILE_SIZE;
    const worldY = (row + tileHeight / 2) * TILE_SIZE;

    const pending: PendingBuildOrder = {
      id: `pbuild_${type}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type,
      col,
      row,
      tileWidth,
      tileHeight,
      worldX,
      worldY,
      costFood: effectiveCost,
    };

    const distToSite = Math.hypot(worldX - queen.x, worldY - queen.y);
    const buildReach = queen.radius + config.radius + TILE_SIZE * 0.75;
    const queenHasQueuedBuilds = Boolean(queen.activeBuildId) || (queen.orderQueue?.some((o) => o.type === 'build') ?? false);

    // If Queen is already right next to the site and has no earlier queued builds, construct immediately!
    if (distToSite <= buildReach && !queenHasQueuedBuilds) {
      this.finalizeBuildingConstruction(type, col, row, effectiveCost);
    } else {
      this.pendingBuilds.push(pending);
      const order: AntOrder = {
        type: 'build',
        targetPos: { x: worldX, y: worldY },
        pendingBuildId: pending.id,
        description: `Construire ${config.name}`,
      };

      // Chain onto Queen's queue if she is already walking to build another structure (or Shift is held)
      if (queenHasQueuedBuilds || keepBuildMode) {
        if (!queen.activeBuildId && queen.state === 'idle') {
          this.executeAntOrder(queen, order);
        } else {
          queen.orderQueue = queen.orderQueue || [];
          queen.orderQueue.push(order);
        }
      } else {
        queen.orderQueue = [];
        this.executeAntOrder(queen, order);
      }

      sound.playCommand();
      this.beacons.push({ x: worldX, y: worldY, type: 'rally', life: 0.9 });
    }

    const nextCost = this.getDynamicBuildCost(type);
    const canKeepBuilding =
      keepBuildMode &&
      this.colonyResources.food >= nextCost &&
      (type !== 'storage_depot' || this.getPlayerStorageDepotCount(true) < STORAGE_DEPOT_MAX_COUNT) &&
      (type !== 'harvester' || this.getPlayerHarvesterCount(true) < HARVESTER_MAX_COUNT);
    if (!canKeepBuilding) {
      this.buildMode = null;
    }
    this.syncUIState();
    return true;
  }

  /**
   * Completes a pending Queen build order once the Queen arrives at the site
   */
  public completePendingBuild(pendingId: string): boolean {
    const idx = this.pendingBuilds.findIndex((pb) => pb.id === pendingId);
    if (idx === -1) return false;

    const pending = this.pendingBuilds[idx];
    this.pendingBuilds.splice(idx, 1);

    const existingBuiltStorage = this.getPlayerStorageDepotCount(false);
    const existingBuiltHarvesters = this.getPlayerHarvesterCount(false);
    // Re-validate tile footprint (with unlimited food check since food was already reserved)
    const check = canPlaceBuildingOnGrid(
      pending.type,
      pending.col,
      pending.row,
      { ...this.colonyResources, food: Math.max(pending.costFood, 999999) },
      (c, r) => this.getTile(c, r),
      this.buildings,
      { existingStorageCount: existingBuiltStorage, existingHarvesterCount: existingBuiltHarvesters }
    );
    if (!check.canPlace) {
      // Refund 100% reserved nectar if site became obstructed
      this.colonyResources.food += pending.costFood;
      sound.playAlert();
      this.syncUIState();
      return false;
    }

    this.finalizeBuildingConstruction(pending.type, pending.col, pending.row, pending.costFood);
    this.syncUIState();
    return true;
  }

  /**
   * Cancels all pending unbuilt blueprints for the Queen and refunds 100% of their reserved food
   */
  public cancelQueenPendingBuilds(queen?: AntEntity): number {
    if (this.pendingBuilds.length === 0) return 0;
    const refunded = this.pendingBuilds.reduce((sum, pb) => sum + pb.costFood, 0);
    const count = this.pendingBuilds.length;
    this.colonyResources.food += refunded;
    this.pendingBuilds = [];

    const q = queen || this.getPlayerQueen();
    if (q) {
      if (q.activeBuildId) q.activeBuildId = null;
      if (q.orderQueue) {
        q.orderQueue = q.orderQueue.filter((o) => o.type !== 'build');
      }
    }
    this.syncUIState();
    return count;
  }

  /**
   * Shared internal finalizer that materializes a BuildingEntity on the map
   */
  private finalizeBuildingConstruction(
    type: BuildingType,
    col: number,
    row: number,
    costFood: number,
    options?: { instant?: boolean }
  ): BuildingEntity {
    const config = BUILDING_CONFIGS[type];
    const { tileWidth, tileHeight } = config;
    const worldX = (col + tileWidth / 2) * TILE_SIZE;
    const worldY = (row + tileHeight / 2) * TILE_SIZE;

    const useStagedConstruction =
      (type === 'harvester' ||
        type === 'turret' ||
        type === 'support_bastion' ||
        type === 'storage_depot' ||
        type === 'soldier_chamber' ||
        type === 'spitter_den' ||
        type === 'mucus_spreader' ||
        type === 'titan_chamber' ||
        type === 'defense_nest') &&
      !options?.instant;
    const stagedDuration =
      type === 'turret'
        ? TURRET_CONSTRUCTION_DURATION
        : type === 'support_bastion'
          ? SUPPORT_CONSTRUCTION_DURATION
          : type === 'storage_depot'
            ? STORAGE_CONSTRUCTION_DURATION
            : type === 'soldier_chamber'
              ? SOLDIER_CHAMBER_CONSTRUCTION_DURATION
              : type === 'spitter_den'
                ? SPITTER_DEN_CONSTRUCTION_DURATION
                : type === 'mucus_spreader'
                  ? MUCUS_DIFFUSER_CONSTRUCTION_DURATION
                  : type === 'titan_chamber'
                    ? TITAN_CHAMBER_CONSTRUCTION_DURATION
                    : type === 'defense_nest'
                      ? DEFENSE_NEST_CONSTRUCTION_DURATION
                      : HARVESTER_CONSTRUCTION_DURATION;
    const buildDuration = useStagedConstruction ? stagedDuration : 1.6;

    const playerQueen = this.getPlayerQueen();
    if (playerQueen && playerQueen.hp > 0) {
      playerQueen.angle = Math.atan2(worldY - playerQueen.y, worldX - playerQueen.x);
      playerQueen.lastBuildTime = performance.now() / 1000;
      playerQueen.lastBuildDuration = buildDuration;
    }

    const turretStats = calculateTurretStats({});
    const building: BuildingEntity = {
      id: `bld_${type}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type,
      team: this.playerTeam,
      name: config.name,
      gridX: col,
      gridY: row,
      tileWidth,
      tileHeight,
      worldX,
      worldY,
      radius: config.radius,
      hp: type === 'turret' ? turretStats.maxHp : config.maxHp,
      maxHp: type === 'turret' ? turretStats.maxHp : config.maxHp,
      costFood,
      spawnTimer: 0,
      spawnInterval:
        type === 'defense_nest'
          ? 7.0
          : type === 'storage_depot' || type === 'support_bastion'
          ? 6.0
          : 1.0,
      spawnedUnitIds: [],
      hasSlowUpgrade: false,
      slowRadius: 180,
      mode: type === 'harvester' ? 'standard' : undefined,
      specialization: type === 'harvester' ? 'none' : undefined,
      passiveTimer: 0,
      turretAttackTimer: 0,
      turretRange: turretStats.range,
      turretDamage: turretStats.damage,
      turretDamageLevel: 0,
      turretRangeLevel: 0,
      turretRegenLevel: 0,
      turretHpLevel: 0,
      buildingRegenLevel: 0,
      defenseGuardLevel: 0,
      localFood: type === 'harvester' ? 0 : undefined,
      localFoodCapacity: type === 'harvester' ? HARVESTER_LOCAL_FOOD_CAP : undefined,
      harvesterProductionLevel: type === 'harvester' ? 0 : undefined,
      storageWorkerLevel: type === 'storage_depot' ? 0 : undefined,
      storageTierLevel: type === 'storage_depot' ? 0 : undefined,
      storageUpkeepPaused: type === 'storage_depot' ? false : undefined,
      supportMitigationLevel: type === 'support_bastion' ? 0 : undefined,
      supportLinkLevel: type === 'support_bastion' ? 0 : undefined,
      linkedBuildingIds: type === 'support_bastion' ? [] : undefined,
      internalFood: type === 'support_bastion' ? 0 : undefined,
      internalFoodCapacity: type === 'support_bastion' ? SUPPORT_BASE_INTERNAL_FOOD_CAP : undefined,
      researchQueue: [],
      regenTimer: 0,
      upkeepTimer: 0,
      isActive: true,
      purchasedUnitCount: 0,
      targetUnitCapacity: (type === 'soldier_chamber' || type === 'spitter_den' || type === 'harvester') ? 1 : 0,
      isProducingTitan: false,
      titanProductionTimer: 0,
      titanProductionDuration: 15.0,
      isConstructing: useStagedConstruction,
      constructionProgress: useStagedConstruction ? 0 : 1,
      constructionDuration: useStagedConstruction ? stagedDuration : 0,
    };

    this.buildings.push(building);
    this.fogDirty = true;
    this.stats.buildingsConstructed = (this.stats.buildingsConstructed || 0) + 1;
    sound.playUpgrade();
    this.spawnParticleBurst(worldX, worldY, useStagedConstruction ? '#fbbf24' : '#38bdf8', 18);

    // If Mucus Spreader: immediately spread mucus in a circle of 3.5 blocks!
    if (type === 'mucus_spreader') {
      for (const tile of this.mapTiles) {
        const dist = Math.hypot(tile.col - col, tile.row - row);
        if (dist <= 3.5 && !tile.blocked) {
          tile.hasMucus = true;
        }
      }
      this.spawnParticleBurst(worldX, worldY, '#a855f7', 24);
    }

    if (this.roomId) {
      multiplayer.sendPeerAction({
        action: 'building_constructed',
        team: this.playerTeam,
        buildingType: type,
        col,
        row,
      });
    }

    // Spawn initial dedicated unit(s) for harvester (once built if staged), soldier chamber, spitter den, storage depot, support bastion
    if (type === 'harvester' && !useStagedConstruction) {
      const dedicatedWorker = this.createAnt('worker', worldX, worldY, {
        assignedBuildingId: building.id,
        isCloaked: false,
        workerRole: 'forager',
      });
      this.ants.push(dedicatedWorker);
      building.spawnedUnitIds.push(dedicatedWorker.id);
      this.spawnParticleBurst(worldX, worldY, '#34d399', 12);
    } else if (type === 'storage_depot' && !useStagedConstruction) {
      const baseWorkers = calculateStorageDepotMaxWorkers(building);
      for (let w = 0; w < baseWorkers; w++) {
        const angle = (w * Math.PI * 2) / baseWorkers;
        const carrier = this.createAnt(
          'worker',
          worldX + Math.cos(angle) * 16,
          worldY + Math.sin(angle) * 16,
          {
            assignedBuildingId: building.id,
            workerRole: 'storage_carrier',
          }
        );
        this.ants.push(carrier);
        building.spawnedUnitIds.push(carrier.id);
      }
      this.spawnParticleBurst(worldX, worldY, '#f59e0b', 18);
    } else if (type === 'support_bastion' && !useStagedConstruction) {
      const supplier = this.createAnt('worker', worldX + 14, worldY + 8, {
        assignedBuildingId: building.id,
        workerRole: 'support_supplier',
      });
      this.ants.push(supplier);
      building.spawnedUnitIds.push(supplier.id);
      this.spawnParticleBurst(worldX, worldY, '#fbbf24', 18);
    } else if (type === 'soldier_chamber' && !useStagedConstruction) {
      const soldier = this.createAnt('soldier', worldX, worldY + 10, {
        assignedBuildingId: building.id,
      });
      this.ants.push(soldier);
      building.spawnedUnitIds.push(soldier.id);
      this.dispatchUnitToBuildingPatrolRally(soldier, building);
      this.spawnParticleBurst(worldX, worldY, '#f87171', 14);
    } else if (type === 'spitter_den' && !useStagedConstruction) {
      const spitter = this.createAnt('spitter', worldX, worldY + 10, {
        assignedBuildingId: building.id,
      });
      this.ants.push(spitter);
      building.spawnedUnitIds.push(spitter.id);
      this.dispatchUnitToBuildingPatrolRally(spitter, building);
      this.spawnParticleBurst(worldX, worldY, '#a3e635', 14);
    }
    // Titan Chamber requires manual purchase (200 N) with production timer, not auto-spawned!

    this.updateColonyPopulation();
    return building;
  }

  /**
   * Construct a building immediately on a cleared tile with mucus (used by direct/programmatic callers)
   */
  public constructBuilding(type: BuildingType, col: number, row: number, keepBuildMode: boolean = false): boolean {
    const config = BUILDING_CONFIGS[type];
    if (!config) return false;

    const existingStorageCount = this.getPlayerStorageDepotCount(true);
    const existingHarvesterCount = this.getPlayerHarvesterCount(true);
    const effectiveCost = getBuildingDynamicCost(type, existingStorageCount);

    const check = canPlaceBuildingOnGrid(
      type,
      col,
      row,
      this.colonyResources,
      (c, r) => this.getTile(c, r),
      this.buildings,
      { existingStorageCount, existingHarvesterCount }
    );
    if (!check.canPlace) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= effectiveCost;
    this.finalizeBuildingConstruction(type, col, row, effectiveCost, { instant: true });

    const nextCost = this.getDynamicBuildCost(type);
    const canKeepBuilding =
      keepBuildMode &&
      this.colonyResources.food >= nextCost &&
      (type !== 'storage_depot' || this.getPlayerStorageDepotCount(true) < STORAGE_DEPOT_MAX_COUNT) &&
      (type !== 'harvester' || this.getPlayerHarvesterCount(true) < HARVESTER_MAX_COUNT);
    if (!canKeepBuilding) {
      this.buildMode = null;
    }
    this.syncUIState();
    return true;
  }

  public cancelBuildMode(): boolean {
    if (!this.buildMode && !this.commandCursor && !this.supportLinkSourceId && !this.rallyPointSourceId) return false;
    this.buildMode = null;
    this.commandCursor = null;
    this.supportLinkSourceId = null;
    this.rallyPointSourceId = null;
    this.rallyPlacementMode = null;
    this.patrolDraftPoints = [];
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Purchases an extra permanent ant on a Soldier Chamber or Spitter Den.
   * Base produces 1 ant. Purchase 1: produces 2 ants (cost 60).
   * Purchase 2: produces 3 ants (cost 70).
   * Increases by +10 each time, up to 10 purchases max (11 ants total).
   */
  public upgradeBuildingAntCapacity(buildingId: string): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b || (b.type !== 'soldier_chamber' && b.type !== 'spitter_den')) return false;

    const currentPurchased = b.purchasedUnitCount || 0;
    if (currentPurchased >= 10) {
      sound.playAlert();
      return false;
    }

    const cost = getBuildingAntUpgradeCost(currentPurchased);
    if (this.colonyResources.food < cost) {
      sound.playAlert();
      return false;
    }

    if (this.colonyResources.population >= this.colonyResources.maxPopulation) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= cost;
    b.purchasedUnitCount = currentPurchased + 1;
    b.targetUnitCapacity = 1 + b.purchasedUnitCount;

    const caste: AntCaste = b.type === 'soldier_chamber' ? 'soldier' : 'spitter';
    const newUnit = this.createAnt(
      caste,
      b.worldX + (Math.random() - 0.5) * 24,
      b.worldY + (Math.random() - 0.5) * 24,
      { assignedBuildingId: b.id }
    );
    this.ants.push(newUnit);
    b.spawnedUnitIds.push(newUnit.id);
    b.lastUnitHatchTime = performance.now() / 1000;
    this.dispatchUnitToBuildingPatrolRally(newUnit, b);
    this.updateColonyPopulation();
    this.stats.antsHatched++;
    sound.playUpgrade();
    this.spawnParticleBurst(b.worldX, b.worldY, caste === 'soldier' ? '#f43f5e' : '#a3e635', 18);
    this.syncUIState();
    return true;
  }

  /**
   * Mutates an individual Form 1 Base Spitter ("Cracheur") into a Form 2 Heavy Artillery Spitter
   * ("Artilleur Lourd" with dorsal acid mortar cannon). Encases the unit inside a glowing Egg Cocoon
   * for HEAVY_SPITTER_MORPH_DURATION (4.0s). When the Heavy Artillery Spitter dies, its spitter_den
   * respawns a Form 1 Base Spitter so the player must mutate again.
   */
  public morphSpitterToHeavy(antId: string): boolean {
    const ant = this.ants.find((a) => a.id === antId);
    if (!ant) return false;
    const check = canMorphSpitterToHeavy(ant, this.colonyResources.food);
    if (!check.canMorph) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= HEAVY_SPITTER_MORPH_COST;
    ant.isMorphing = true;
    ant.morphDuration = HEAVY_SPITTER_MORPH_DURATION;
    ant.morphTimer = HEAVY_SPITTER_MORPH_DURATION;
    ant.vx = 0;
    ant.vy = 0;
    ant.targetPos = null;
    ant.targetEntityId = null;
    ant.targetTileKey = null;
    ant.orderQueue = [];
    ant.commandMode = 'auto';
    ant.hasManualOrder = false;
    ant.state = 'idle';

    sound.playUpgrade();
    this.spawnParticleBurst(ant.x, ant.y, '#a3e635', 16);
    this.spawnParticleBurst(ant.x, ant.y, '#fde047', 10);
    this.syncUIState();
    return true;
  }

  /**
   * Mutates all eligible currently selected base Spitters into Heavy Artillery Spitters
   * (stopping cleanly if food runs out). Returns the number of Spitters that started morphing.
   */
  public morphSelectedSpittersToHeavy(): number {
    let morphed = 0;
    for (const ant of this.ants) {
      if (!ant.selected || ant.hp <= 0 || ant.caste !== 'spitter') continue;
      if (ant.spitterForm === 'heavy' || ant.isMorphing) continue;
      if (this.colonyResources.food < HEAVY_SPITTER_MORPH_COST) {
        if (morphed === 0) sound.playAlert();
        break;
      }
      if (this.morphSpitterToHeavy(ant.id)) {
        morphed++;
      }
    }
    return morphed;
  }

  /**
   * Purchases a Titan Colossus from the Titan Chamber (cost: 200 food).
   * Has a production time (15s), does NOT produce titans indefinitely.
   */
  public buyTitan(buildingId: string): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b || b.type !== 'titan_chamber') return false;

    if (b.isProducingTitan) {
      sound.playAlert();
      return false;
    }

    if (this.colonyResources.food < 200) {
      sound.playAlert();
      return false;
    }

    if (this.colonyResources.population >= this.colonyResources.maxPopulation) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= 200;
    b.isProducingTitan = true;
    b.titanProductionTimer = 15.0;
    b.titanProductionDuration = 15.0;
    sound.playUpgrade();
    this.spawnParticleBurst(b.worldX, b.worldY, '#818cf8', 22);
    this.syncUIState();
    return true;
  }

  /**
   * Trains an extra combat unit directly from the selected building
   */
  public trainUnitFromBuilding(buildingId: string): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b) return false;

    if (b.type === 'soldier_chamber' || b.type === 'spitter_den') {
      return this.upgradeBuildingAntCapacity(buildingId);
    }
    if (b.type === 'titan_chamber') {
      return this.buyTitan(buildingId);
    }
    if (b.type === 'harvester' && b.mode !== 'passive_siphon') {
      if (this.colonyResources.food < 20) {
        sound.playAlert();
        return false;
      }
      if (this.colonyResources.population >= this.colonyResources.maxPopulation) {
        sound.playAlert();
        return false;
      }
      this.colonyResources.food -= 20;
      b.targetUnitCapacity = (b.targetUnitCapacity || 1) + 1;
      const worker = this.createAnt('worker', b.worldX, b.worldY, {
        assignedBuildingId: b.id,
        isCloaked: b.mode === 'stealth_worker',
      });
      this.ants.push(worker);
      b.spawnedUnitIds.push(worker.id);
      this.updateColonyPopulation();
      this.stats.antsHatched++;
      sound.playHatch();
      this.syncUIState();
      return true;
    }
    return false;
  }

  /**
   * Selects all combat units assigned to a specific building so player can command them
   */
  public selectBuildingUnits(buildingId: string) {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b) return;

    const assigned = this.ants.filter((a) => a.assignedBuildingId === b.id && a.hp > 0);
    if (assigned.length > 0) {
      this.ants.forEach((a) => {
        a.selected = a.assignedBuildingId === b.id;
      });
      this.selectedBuilding = null;
      sound.playSelect();
      this.centerOn(assigned[0].x, assigned[0].y);
      this.syncUIState();
    }
  }

  /**
   * Specializes a Harvester permanently into either:
   * - 'stealth_worker' : Cloaks the worker permanently. Cost starts at 5 food, increases by +1 each time.
   * - 'passive_siphon' : Worker moves inside, generates +2 food every 4s. Cost starts at 10 food, increases by +1 each time.
   * Once specialized, it CANNOT be modified or reverted!
   */
  public specializeHarvester(buildingId: string, spec: 'stealth_worker' | 'passive_siphon'): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b || b.type !== 'harvester') return false;

    // Permanent choice check: if already specialized, cannot change!
    if (b.specialization && b.specialization !== 'none') {
      sound.playAlert();
      return false;
    }

    if (spec === 'stealth_worker') {
      const cost = getStealthUpgradeCost(this.stealthHarvesterCount);
      if (this.colonyResources.food < cost) {
        sound.playAlert();
        return false;
      }

      this.colonyResources.food -= cost;
      this.stealthHarvesterCount++;
      b.specialization = 'stealth_worker';
      b.mode = 'stealth_worker';

      // Find dedicated worker and cloak it
      const worker = this.ants.find((a) => a.assignedBuildingId === b.id);
      if (worker) {
        worker.isCloaked = true;
      }
      sound.playUpgrade();
      this.spawnParticleBurst(b.worldX, b.worldY, '#38bdf8', 25);
      this.syncUIState();
      return true;
    } else if (spec === 'passive_siphon') {
      const cost = getPassiveUpgradeCost(this.passiveHarvesterCount);
      if (this.colonyResources.food < cost) {
        sound.playAlert();
        return false;
      }

      this.colonyResources.food -= cost;
      this.passiveHarvesterCount++;
      b.specialization = 'passive_siphon';
      b.mode = 'passive_siphon';
      b.passiveTimer = 0;

      // Dedicated worker disappears into building
      this.ants = this.ants.filter((a) => a.assignedBuildingId !== b.id);
      b.spawnedUnitIds = [];
      this.updateColonyPopulation();

      sound.playUpgrade();
      this.spawnParticleBurst(b.worldX, b.worldY, '#c084fc', 25);
      this.syncUIState();
      return true;
    }

    return false;
  }

  /**
   * Batch-converts all eligible unspecialized Forager Nests into Passive Siphon mode in one click.
   * Returns the number of nests converted.
   */
  public specializeAllHarvestersToSiphon(): number {
    const eligible = this.buildings.filter(
      (b) => b.type === 'harvester' && b.hp > 0 && (!b.specialization || b.specialization === 'none')
    );
    if (eligible.length === 0) return 0;

    let converted = 0;
    for (const nest of eligible) {
      const cost = getPassiveUpgradeCost(this.passiveHarvesterCount);
      if (this.colonyResources.food < cost) break;

      this.colonyResources.food -= cost;
      this.passiveHarvesterCount++;
      nest.specialization = 'passive_siphon';
      nest.mode = 'passive_siphon';
      nest.passiveTimer = 0;
      this.ants = this.ants.filter((a) => a.assignedBuildingId !== nest.id);
      nest.spawnedUnitIds = [];
      this.spawnParticleBurst(nest.worldX, nest.worldY, '#c084fc', 18);
      converted++;
    }

    if (converted > 0) {
      this.updateColonyPopulation();
      sound.playUpgrade();
      this.syncUIState();
    } else {
      sound.playAlert();
    }
    return converted;
  }

  /**
   * Returns count and total progressive cost of all unspecialized Forager Nests ready for Siphon
   */
  public getBatchSiphonSummary(): { count: number; totalCost: number } {
    const count = this.buildings.filter(
      (b) => b.type === 'harvester' && b.hp > 0 && (!b.specialization || b.specialization === 'none')
    ).length;
    return {
      count,
      totalCost: calculateBatchSiphonCost(this.passiveHarvesterCount, count),
    };
  }

  /**
   * Finds the nearest active Forager Nest for a given world position.
   * Workers carrying food prioritize delivering their harvest to the closest nest.
   */
  public getNearestForagerNest(x: number, y: number, team?: string): BuildingEntity | null {
    let nearest: BuildingEntity | null = null;
    let minDist = Infinity;
    for (const b of this.buildings) {
      if (b.type === 'harvester' && b.hp > 0 && (!team || !b.team || b.team === team)) {
        const d = Math.hypot(b.worldX - x, b.worldY - y);
        if (d < minDist) {
          minDist = d;
          nearest = b;
        }
      }
    }
    return nearest;
  }

  /**
   * Gets the central colony base anchor (barracks, forager nest, queen, or primary building)
   */
  public getColonyBaseAnchor(team?: string): { x: number; y: number } | null {
    // 1. Soldier Chamber (barracks)
    const soldierChamber = this.buildings.find(
      (b) => b.type === 'soldier_chamber' && b.hp > 0 && (!team || !b.team || b.team === team)
    );
    if (soldierChamber) return { x: soldierChamber.worldX, y: soldierChamber.worldY };

    // 2. Forager Nest
    const nest = this.buildings.find(
      (b) => b.type === 'harvester' && b.hp > 0 && (!team || !b.team || b.team === team)
    );
    if (nest) return { x: nest.worldX, y: nest.worldY };

    // 3. Queen
    const queen = this.ants.find((a) => a.caste === 'queen' && a.hp > 0 && (!team || !a.team || a.team === team));
    if (queen) return { x: queen.x, y: queen.y };

    // 4. Any active team building
    const anyB = this.buildings.find((b) => b.hp > 0 && (!team || !b.team || b.team === team));
    if (anyB) return { x: anyB.worldX, y: anyB.worldY };

    return null;
  }

  /**
   * Checks if a world position is within proximity of any base structure or Queen
   */
  public isNearColonyBase(x: number, y: number, team?: string, threshold: number = 130): boolean {
    const nearBld = this.buildings.some(
      (b) => b.hp > 0 && (!team || !b.team || b.team === team) && Math.hypot(b.worldX - x, b.worldY - y) <= threshold
    );
    if (nearBld) return true;

    const nearQueen = this.ants.some(
      (a) => a.caste === 'queen' && a.hp > 0 && (!team || !a.team || a.team === team) && Math.hypot(a.x - x, a.y - y) <= threshold
    );
    return nearQueen;
  }

  public hatchAnt(caste: AntCaste): boolean {
    if (this.colonyResources.larvae < 1) return false;
    const config = CASTE_CONFIGS[caste];
    if (this.colonyResources.food < config.foodCost) return false;
    if (this.colonyResources.population >= this.colonyResources.maxPopulation) return false;

    // Military units require their specific buildings!
    if (!isCasteUnlocked(caste, this.buildings)) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= config.foodCost;
    this.colonyResources.larvae -= 1;

    // Find respective building or spawn near queen
    let spawnX = this.worldWidth / 2;
    let spawnY = this.worldHeight / 2;
    if (caste === 'soldier') {
      const chamber = this.buildings.find((b) => b.type === 'soldier_chamber');
      if (chamber) {
        spawnX = chamber.worldX;
        spawnY = chamber.worldY;
      }
    } else if (caste === 'spitter') {
      const den = this.buildings.find((b) => b.type === 'spitter_den');
      if (den) {
        spawnX = den.worldX;
        spawnY = den.worldY;
      }
    } else if (caste === 'titan') {
      const chamber = this.buildings.find((b) => b.type === 'titan_chamber');
      if (chamber) {
        spawnX = chamber.worldX;
        spawnY = chamber.worldY;
      }
    } else {
      const queen = this.ants.find((a) => a.caste === 'queen');
      if (queen) {
        spawnX = queen.x;
        spawnY = queen.y;
      }
    }

    const offsetX = (Math.random() - 0.5) * 50;
    const offsetY = (Math.random() - 0.5) * 50;

    const newAnt = this.createAnt(caste, spawnX + offsetX, spawnY + offsetY);
    this.ants.push(newAnt);
    this.stats.antsHatched++;
    this.updateColonyPopulation();

    sound.playHatch();
    this.spawnParticleBurst(spawnX + offsetX, spawnY + offsetY, '#10b981', 12);
    return true;
  }

  /**
   * Queues a colony upgrade through the Queen (max 3 in queue, progressive 50/70/90/110s timer, no duplicate upgrade in queue)
   */
  public queueQueenUpgrade(upgradeId: QueenUpgradeId): boolean {
    const config = QUEEN_UPGRADE_CONFIGS.find((u) => u.id === upgradeId);
    if (!config) return false;

    const currentLvl = this.upgrades[upgradeId] || 0;
    const costFood = getUpgradeCost(config, currentLvl).food;
    const check = canQueueResearch(
      this.queenResearchQueue,
      upgradeId,
      currentLvl,
      config.maxLevel,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = currentLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    this.queenResearchQueue.push({
      id: `qres_${upgradeId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId,
      name: config.name,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Backwards-compatible alias for queuing a Queen upgrade
   */
  public purchaseUpgrade(upgradeId: QueenUpgradeId): boolean {
    return this.queueQueenUpgrade(upgradeId);
  }

  /**
   * Cancels a queued or active Queen upgrade and refunds 100% of its food cost
   */
  public cancelQueenResearch(index: number): boolean {
    if (index < 0 || index >= this.queenResearchQueue.length) return false;
    const [removed] = this.queenResearchQueue.splice(index, 1);
    if (!removed) return false;
    this.colonyResources.food += removed.costFood;
    sound.playSelect();
    this.syncUIState();
    return true;
  }

  private applyQueenUpgradeCompletion(upgradeId: QueenUpgradeId) {
    const config = QUEEN_UPGRADE_CONFIGS.find((u) => u.id === upgradeId);
    if (!config) return;
    const currentLvl = this.upgrades[upgradeId] || 0;
    if (currentLvl >= config.maxLevel) return;

    this.upgrades[upgradeId] = currentLvl + 1;

    // Apply retroactively to living colony units
    if (upgradeId === 'meleeDamageLevel') {
      this.ants.forEach((a) => {
        if (a.caste === 'spitter') return; // Spitters use personal Acid upgrade only
        if (a.caste === 'titan' && this.queenType === 'fire') {
          a.damage = calculateFireTitanDamage(this.upgrades);
        } else {
          a.damage = calculateAntDamage(a.caste, this.upgrades);
        }
      });
    } else if (upgradeId === 'spitterDamageLevel') {
      this.ants.forEach((a) => {
        if (a.caste === 'spitter') {
          a.damage = calculateSpitterStats(
            a.spitterForm === 'heavy' ? 'heavy' : 'base',
            this.upgrades
          ).damage;
        }
      });
    } else if (upgradeId === 'soldierSpeedLevel') {
      const spd = calculateAntSpeed('soldier', this.upgrades);
      this.ants.forEach((a) => {
        if (a.caste === 'soldier') a.speed = spd;
      });
    } else if (upgradeId === 'titanHpLevel') {
      const newMax = calculateAntMaxHp('titan', this.upgrades, this.queenType);
      this.ants.forEach((a) => {
        if (a.caste === 'titan') {
          a.maxHp = newMax;
          a.hp = Math.min(a.maxHp, a.hp + 150);
        }
      });
    }

    const queen = this.getPlayerQueen();
    sound.playUpgrade();
    this.spawnParticleBurst(queen?.x || 1200, queen?.y || 960, '#fbbf24', 24);
    this.syncUIState();
  }

  private updateQueenResearch(dt: number) {
    if (this.queenResearchQueue.length === 0) return;
    const active = this.queenResearchQueue[0];
    active.remaining -= dt;
    if (active.remaining <= 0) {
      this.queenResearchQueue.shift();
      this.applyQueenUpgradeCompletion(active.upgradeId as QueenUpgradeId);
    }
  }

  /**
   * Queues a local upgrade on a SPECIFIC turret (max 3 in queue, progressive 50/70/90/110s timer).
   * While upgrading, the turret is disabled and cannot shoot.
   */
  public queueTurretUpgrade(buildingId: string, upgradeId: TurretUpgradeId): boolean {
    const turret = this.buildings.find((b) => b.id === buildingId && b.type === 'turret');
    if (!turret) return false;

    const config = TURRET_UPGRADE_CONFIGS.find((u) => u.id === upgradeId);
    if (!config) return false;

    if (!turret.researchQueue) turret.researchQueue = [];
    const currentLvl = (turret[upgradeId] as number) || 0;
    const costFood = getUpgradeCost(config, currentLvl).food;

    const check = canQueueResearch(
      turret.researchQueue,
      upgradeId,
      currentLvl,
      config.maxLevel,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = currentLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    turret.researchQueue.push({
      id: `tres_${turret.id}_${upgradeId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId,
      name: config.name,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Building Regeneration upgrade (2 levels max) on ANY specific building.
   * For turrets, delegates to queueTurretUpgrade('turretRegenLevel') so turret rules remain unified.
   */
  public queueBuildingRegenUpgrade(buildingId: string): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b) return false;
    if (b.type === 'turret') {
      return this.queueTurretUpgrade(buildingId, 'turretRegenLevel');
    }

    if (!b.researchQueue) b.researchQueue = [];
    const currentLvl = b.buildingRegenLevel || 0;
    const costFood = getUpgradeCost(BUILDING_REGEN_UPGRADE_CONFIG, currentLvl).food;

    const check = canQueueResearch(
      b.researchQueue,
      'buildingRegenLevel',
      currentLvl,
      BUILDING_REGEN_UPGRADE_CONFIG.maxLevel,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = currentLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    b.researchQueue.push({
      id: `bres_${b.id}_regen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'buildingRegenLevel',
      name: BUILDING_REGEN_UPGRADE_CONFIG.name,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Cancels a queued or active local upgrade on ANY specific building and refunds 100% food
   */
  public cancelBuildingResearch(buildingId: string, index: number): boolean {
    const b = this.buildings.find((bld) => bld.id === buildingId);
    if (!b || !b.researchQueue) return false;
    if (index < 0 || index >= b.researchQueue.length) return false;

    const [removed] = b.researchQueue.splice(index, 1);
    if (!removed) return false;

    this.colonyResources.food += removed.costFood;
    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Cancels a queued or active local upgrade on a specific turret and refunds 100% food
   */
  public cancelTurretResearch(buildingId: string, index: number): boolean {
    return this.cancelBuildingResearch(buildingId, index);
  }

  /**
   * Queues a personal Defense Nest Guard Capacity upgrade (3 levels max, progressive timer).
   * Base nest maintains 2 guards; each level adds +1 guard (up to 5 guards at level 3).
   * Dead guards are automatically regenerated up to the nest's personal capacity.
   */
  public queueDefenseNestGuardUpgrade(buildingId: string): boolean {
    const nest = this.buildings.find((b) => b.id === buildingId && b.type === 'defense_nest');
    if (!nest) return false;

    if (!nest.researchQueue) nest.researchQueue = [];
    const currentLvl = nest.defenseGuardLevel || 0;
    const costFood = getUpgradeCost(DEFENSE_GUARD_UPGRADE_CONFIG, currentLvl).food;

    const check = canQueueResearch(
      nest.researchQueue,
      'defenseGuardLevel',
      currentLvl,
      DEFENSE_GUARD_UPGRADE_CONFIG.maxLevel,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = currentLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    nest.researchQueue.push({
      id: `dres_${nest.id}_guards_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'defenseGuardLevel',
      name: DEFENSE_GUARD_UPGRADE_CONFIG.name,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Instant local Slow Slime upgrade for a SPECIFIC Defense Nest only
   */
  public upgradeDefenseNestSlow(buildingId: string): boolean {
    const nest = this.buildings.find((b) => b.id === buildingId && b.type === 'defense_nest');
    if (!nest || nest.hasSlowUpgrade) return false;
    if (this.colonyResources.food < DEFENSE_SLOW_UPGRADE_COST) {
      sound.playAlert();
      return false;
    }

    this.colonyResources.food -= DEFENSE_SLOW_UPGRADE_COST;
    nest.hasSlowUpgrade = true;
    sound.playUpgrade();
    this.spawnParticleBurst(nest.worldX, nest.worldY, '#c084fc', 22);
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Forager Nest production multiplier upgrade (1500 N -> x2, 3500 N -> x4).
   * Strictly requires all 20/20 Forager Nests to be actively built before starting!
   * Existing upgraded nests keep their bonus even if a nest is later destroyed (back to 19/20).
   */
  public queueHarvesterProductionUpgrade(buildingId: string): boolean {
    const nest = this.buildings.find((b) => b.id === buildingId && b.type === 'harvester' && b.hp > 0);
    if (!nest) return false;
    if (!nest.researchQueue) nest.researchQueue = [];

    const activeHarvesters = this.getPlayerHarvesterCount(false);
    if (activeHarvesters < HARVESTER_MAX_COUNT) {
      sound.playAlert();
      return false;
    }

    const currentLvl = nest.harvesterProductionLevel || 0;
    const queuedCount = nest.researchQueue.filter((q) => q.upgradeId === 'harvesterProductionLevel').length;
    const effectiveLvl = currentLvl + queuedCount;
    const costFood = getHarvesterProductionUpgradeCost(effectiveLvl);

    const check = canQueueResearch(
      nest.researchQueue,
      'harvesterProductionLevel',
      currentLvl,
      HARVESTER_PRODUCTION_MAX_LEVEL,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = effectiveLvl + 1;
    const nextMult = getHarvesterProductionMultiplier(targetLevel);
    const duration = getHarvesterProductionUpgradeDuration(targetLevel);
    this.colonyResources.food -= costFood;
    nest.researchQueue.push({
      id: `hres_${nest.id}_prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'harvesterProductionLevel',
      name: `Production ×${nextMult}`,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Storage Depot Worker upgrade (200 N -> 3 workers, 500 N -> 4 workers max).
   */
  public queueStorageWorkerUpgrade(buildingId: string): boolean {
    const depot = this.buildings.find((b) => b.id === buildingId && b.type === 'storage_depot');
    if (!depot) return false;
    if (!depot.researchQueue) depot.researchQueue = [];

    const currentLvl = depot.storageWorkerLevel || 0;
    const queuedCount = depot.researchQueue.filter((q) => q.upgradeId === 'storageWorkerLevel').length;
    const effectiveLvl = currentLvl + queuedCount;
    const costFood = getStorageWorkerUpgradeCost(effectiveLvl);

    const check = canQueueResearch(
      depot.researchQueue,
      'storageWorkerLevel',
      currentLvl,
      STORAGE_WORKER_UPGRADE_COSTS.length,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = effectiveLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    depot.researchQueue.push({
      id: `sres_${depot.id}_worker_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'storageWorkerLevel',
      name: `Ouvrier Porteur (${2 + targetLevel}/4)`,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Storage Depot Capacity Tier upgrade (+2000 cap per tier, 7 tiers max).
   * Tiers 5, 6, 7 incur per-wave upkeep (100/200/300 N).
   */
  public queueStorageTierUpgrade(buildingId: string): boolean {
    const depot = this.buildings.find((b) => b.id === buildingId && b.type === 'storage_depot');
    if (!depot) return false;
    if (!depot.researchQueue) depot.researchQueue = [];

    const currentLvl = depot.storageTierLevel || 0;
    const queuedCount = depot.researchQueue.filter((q) => q.upgradeId === 'storageTierLevel').length;
    const effectiveLvl = currentLvl + queuedCount;
    const costFood = getStorageTierUpgradeCost(effectiveLvl);

    const check = canQueueResearch(
      depot.researchQueue,
      'storageTierLevel',
      currentLvl,
      STORAGE_MAX_TIER,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = effectiveLvl + 1;
    const duration = getResearchDuration(Math.min(4, targetLevel));
    this.colonyResources.food -= costFood;
    depot.researchQueue.push({
      id: `sres_${depot.id}_tier_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'storageTierLevel',
      name: `Palier Stockage ${targetLevel}/7`,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Support Bastion Mitigation upgrade (+10% dmg reduction per tier, 6 tiers max -> 70%).
   */
  public queueSupportMitigationUpgrade(buildingId: string): boolean {
    const bastion = this.buildings.find((b) => b.id === buildingId && b.type === 'support_bastion');
    if (!bastion) return false;
    if (!bastion.researchQueue) bastion.researchQueue = [];

    const currentLvl = bastion.supportMitigationLevel || 0;
    const queuedCount = bastion.researchQueue.filter((q) => q.upgradeId === 'supportMitigationLevel').length;
    const effectiveLvl = currentLvl + queuedCount;
    const costFood = getSupportMitigationUpgradeCost(effectiveLvl);

    const check = canQueueResearch(
      bastion.researchQueue,
      'supportMitigationLevel',
      currentLvl,
      SUPPORT_MAX_MITIGATION_LEVEL,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = effectiveLvl + 1;
    const duration = getResearchDuration(Math.min(4, targetLevel));
    this.colonyResources.food -= costFood;
    bastion.researchQueue.push({
      id: `bres_${bastion.id}_mit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'supportMitigationLevel',
      name: `Bouclier ${Math.round((0.1 + targetLevel * 0.1) * 100)}%`,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Queues a personal Support Bastion Link Capacity upgrade (200 N -> 3 buildings, 500 N -> 4 buildings max).
   */
  public queueSupportLinkUpgrade(buildingId: string): boolean {
    const bastion = this.buildings.find((b) => b.id === buildingId && b.type === 'support_bastion');
    if (!bastion) return false;
    if (!bastion.researchQueue) bastion.researchQueue = [];

    const currentLvl = bastion.supportLinkLevel || 0;
    const queuedCount = bastion.researchQueue.filter((q) => q.upgradeId === 'supportLinkLevel').length;
    const effectiveLvl = currentLvl + queuedCount;
    const costFood = getSupportLinkUpgradeCost(effectiveLvl);

    const check = canQueueResearch(
      bastion.researchQueue,
      'supportLinkLevel',
      currentLvl,
      SUPPORT_LINK_UPGRADE_COSTS.length,
      this.colonyResources.food,
      costFood
    );
    if (!check.ok) {
      sound.playAlert();
      return false;
    }

    const targetLevel = effectiveLvl + 1;
    const duration = getResearchDuration(targetLevel);
    this.colonyResources.food -= costFood;
    bastion.researchQueue.push({
      id: `bres_${bastion.id}_link_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      upgradeId: 'supportLinkLevel',
      name: `Liaison Soutien (${2 + targetLevel}/4)`,
      targetLevel,
      costFood,
      duration,
      remaining: duration,
    });

    sound.playSelect();
    this.syncUIState();
    return true;
  }

  /**
   * Enters or toggles adjacent building link selection mode for a Support Bastion.
   */
  public enterSupportLinkMode(buildingId: string): boolean {
    const bastion = this.buildings.find((b) => b.id === buildingId && b.type === 'support_bastion' && b.hp > 0);
    if (!bastion) return false;
    if (this.supportLinkSourceId === buildingId) {
      this.supportLinkSourceId = null;
    } else {
      this.supportLinkSourceId = buildingId;
      this.buildMode = null;
      this.commandCursor = null;
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    this.refreshCanvasCursor();
    this.syncUIState();
    return this.supportLinkSourceId === buildingId;
  }

  public cancelSupportLinkMode(): boolean {
    if (!this.supportLinkSourceId) return false;
    this.supportLinkSourceId = null;
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Links or unlinks an adjacent (<= 1 tile, including diagonals) friendly building to a Support Bastion.
   * Anti-stacking: linking a building automatically unlinks it from any other Support Bastion.
   */
  public toggleSupportBuildingLink(
    supportId: string,
    targetBuildingId: string
  ): { ok: boolean; linked: boolean; reason?: string } {
    const bastion = this.buildings.find((b) => b.id === supportId && b.type === 'support_bastion' && b.hp > 0);
    const target = this.buildings.find((b) => b.id === targetBuildingId && b.hp > 0);
    if (!bastion || !target) {
      return { ok: false, linked: false, reason: 'Bâtiment introuvable.' };
    }
    if (bastion.id === target.id) {
      return { ok: false, linked: false, reason: 'Un Bastion ne peut pas se protéger lui-même.' };
    }
    if (bastion.team && target.team && bastion.team !== target.team) {
      return { ok: false, linked: false, reason: 'Impossible de lier un bâtiment ennemi.' };
    }
    if (!areBuildingsAdjacentOneTile(bastion, target)) {
      sound.playAlert();
      return { ok: false, linked: false, reason: 'Le bâtiment doit être adjacent (1 bloc max autour du Bastion).' };
    }

    if (!bastion.linkedBuildingIds) bastion.linkedBuildingIds = [];
    // Clean stale IDs first
    bastion.linkedBuildingIds = bastion.linkedBuildingIds.filter((id) =>
      this.buildings.some((b) => b.id === id && b.hp > 0)
    );

    const existingIdx = bastion.linkedBuildingIds.indexOf(target.id);
    if (existingIdx !== -1) {
      bastion.linkedBuildingIds.splice(existingIdx, 1);
      sound.playSelect();
      this.syncUIState();
      return { ok: true, linked: false };
    }

    const maxLinks = calculateSupportMaxLinks(bastion);
    if (bastion.linkedBuildingIds.length >= maxLinks) {
      sound.playAlert();
      return { ok: false, linked: false, reason: `Limite atteinte (${maxLinks} bâtiments liés max).` };
    }

    // Anti-stacking guard: unlink target from any other Support Bastion
    for (const other of this.buildings) {
      if (other.id !== bastion.id && other.type === 'support_bastion' && other.linkedBuildingIds) {
        other.linkedBuildingIds = other.linkedBuildingIds.filter((id) => id !== target.id);
      }
    }

    bastion.linkedBuildingIds.push(target.id);
    sound.playUpgrade();
    this.spawnParticleBurst(target.worldX, target.worldY, '#22d3ee', 14);
    this.syncUIState();
    return { ok: true, linked: true };
  }

  /**
   * Resolves a clicked/tapped friendly building while in Support Link mode.
   * Uses both exact/padded world AABB lookup and 3D screen-space candidate fallback so angled 3D
   * meshes and Android thumb taps reliably select adjacent buildings without accidentally hitting the Bastion.
   */
  private pickSupportLinkTarget(
    screenX: number,
    screenY: number,
    worldPos: { x: number; y: number },
    worldPadding: number,
    screenRadius: number
  ): BuildingEntity | null {
    const sourceId = this.supportLinkSourceId;
    if (!sourceId) return null;
    const bastion = this.buildings.find((b) => b.id === sourceId && b.type === 'support_bastion' && b.hp > 0);
    if (!bastion) return null;

    // 1. Direct world-space building lookup (exact footprint or nearest padded center)
    const worldHit = this.getBuildingAtWorld(worldPos.x, worldPos.y, worldPadding);
    if (worldHit && worldHit.id !== sourceId) {
      return worldHit;
    }

    // 2. Screen-space fallback on projected 3D centers of valid adjacent friendly buildings
    //    (crucial on Android and angled 3D camera where tapping a tall turret's canopy lands behind its footprint)
    const project = this.makeScreenProjector();
    let bestCand: BuildingEntity | null = null;
    let bestDistSq = screenRadius * screenRadius;
    for (const cand of this.buildings) {
      if (cand.id === sourceId || cand.hp <= 0) continue;
      if (bastion.team && cand.team && bastion.team !== cand.team) continue;
      if (!areBuildingsAdjacentOneTile(bastion, cand)) continue;
      const sp = project(cand.worldX, cand.worldY, 16);
      if (!sp.visible) continue;
      const dx = sp.x - screenX;
      const dy = sp.y - screenY;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        bestCand = cand;
      }
    }
    return bestCand;
  }

  /**
   * Enters or toggles classic rally ('rally') or multi-point patrol ('patrol') placement mode
   * for a unit production building (Soldier Chamber, Spitter Den, or Titan Chamber).
   */
  public enterRallyPointMode(buildingId: string, mode: 'rally' | 'patrol' = 'rally'): boolean {
    const b = this.buildings.find(
      (bld) => bld.id === buildingId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    if (!b) return false;
    if (this.rallyPointSourceId === buildingId && this.rallyPlacementMode === mode) {
      if (mode === 'patrol' && this.patrolDraftPoints.length >= 2) {
        this.finishPatrolRallyMode();
      } else {
        this.cancelRallyPointMode();
      }
      return false;
    }
    this.rallyPointSourceId = buildingId;
    this.rallyPlacementMode = mode;
    this.patrolDraftPoints = [];
    this.buildMode = null;
    this.commandCursor = null;
    this.supportLinkSourceId = null;
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Completes multi-point patrol placement if at least 2 points (A -> B...) were placed.
   * If fewer than 2 points were placed, discards the incomplete single point cleanly.
   */
  public finishPatrolRallyMode(): boolean {
    if (!this.rallyPointSourceId || this.rallyPlacementMode !== 'patrol') return false;
    const b = this.buildings.find(
      (bld) => bld.id === this.rallyPointSourceId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    const hasValidRoute = this.patrolDraftPoints.length >= 2 && Boolean(b);
    if (hasValidRoute && b) {
      b.patrolRallyPoints = this.patrolDraftPoints.map((pt) => ({ ...pt }));
      b.rallyPoint = null;
      sound.playSelect();
    }
    this.rallyPointSourceId = null;
    this.rallyPlacementMode = null;
    this.patrolDraftPoints = [];
    this.refreshCanvasCursor();
    this.syncUIState();
    return hasValidRoute;
  }

  public cancelRallyPointMode(): boolean {
    if (!this.rallyPointSourceId) return false;
    this.rallyPointSourceId = null;
    this.rallyPlacementMode = null;
    this.patrolDraftPoints = [];
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Sets a CLASSIC single rally destination on a unit production building.
   * Newly spawned units march (attack-move) to this point and guard there (not a patrol).
   */
  public setBuildingRallyPoint(buildingId: string, worldX: number, worldY: number): boolean {
    const b = this.buildings.find(
      (bld) => bld.id === buildingId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    if (!b) return false;

    const snapped = getWalkableTarget(worldX, worldY, 12, this.mapTiles);
    b.rallyPoint = { x: snapped.x, y: snapped.y };
    b.patrolRallyPoints = [];
    if (this.rallyPointSourceId === buildingId) {
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    sound.playCommand();
    this.beacons.push({ x: snapped.x, y: snapped.y, type: 'rally', life: 1.0 });
    this.spawnParticleBurst(snapped.x, snapped.y, '#f59e0b', 12);
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Appends a waypoint (A, B, C, D...) to the active multi-point patrol route of a unit production building.
   * Rule: The 1st point (A) is NOT a patrol by itself. Patrol only activates once >= 2 points (A -> B...)
   * are placed, and units then patrol strictly between A -> B -> C -> D -> A (not back to the building).
   */
  public addPatrolRallyWaypoint(buildingId: string, worldX: number, worldY: number): number {
    const b = this.buildings.find(
      (bld) => bld.id === buildingId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    if (!b) return 0;

    if (this.rallyPointSourceId !== buildingId || this.rallyPlacementMode !== 'patrol') {
      this.rallyPointSourceId = buildingId;
      this.rallyPlacementMode = 'patrol';
      this.patrolDraftPoints = [];
    }

    const MAX_PATROL_WAYPOINTS = 8;
    if (this.patrolDraftPoints.length >= MAX_PATROL_WAYPOINTS) {
      sound.playAlert();
      return this.patrolDraftPoints.length;
    }

    const snapped = getWalkableTarget(worldX, worldY, 12, this.mapTiles);
    const prev = this.patrolDraftPoints[this.patrolDraftPoints.length - 1];
    if (prev && Math.hypot(snapped.x - prev.x, snapped.y - prev.y) < 20) {
      sound.playAlert();
      return this.patrolDraftPoints.length;
    }

    this.patrolDraftPoints.push({ x: snapped.x, y: snapped.y });

    if (this.patrolDraftPoints.length === 1) {
      // Point A only: not a valid patrol yet — wait for Point B
      sound.playSelect();
      this.spawnParticleBurst(snapped.x, snapped.y, '#7dd3fc', 8);
    } else {
      // >= 2 points (A -> B -> C -> D...): commit live multi-point patrol route!
      b.patrolRallyPoints = this.patrolDraftPoints.map((pt) => ({ ...pt }));
      b.rallyPoint = null;
      sound.playCommand();
      this.beacons.push({ x: snapped.x, y: snapped.y, type: 'rally', life: 1.0 });
      this.spawnParticleBurst(snapped.x, snapped.y, '#38bdf8', 12);
    }

    this.refreshCanvasCursor();
    this.syncUIState();
    return this.patrolDraftPoints.length;
  }

  /**
   * Programmatically sets a complete multi-point patrol route (requires at least 2 waypoints).
   */
  public setBuildingPatrolRoute(buildingId: string, points: Vector2D[]): boolean {
    const b = this.buildings.find(
      (bld) => bld.id === buildingId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    if (!b || points.length < 2) return false;
    b.patrolRallyPoints = points.slice(0, 8).map((pt) => {
      const snapped = getWalkableTarget(pt.x, pt.y, 12, this.mapTiles);
      return { x: snapped.x, y: snapped.y };
    });
    b.rallyPoint = null;
    if (this.rallyPointSourceId === buildingId) {
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    sound.playCommand();
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Clears both classic rally point and multi-point patrol route from a unit production building.
   */
  public clearBuildingRallyPoint(buildingId: string): boolean {
    const b = this.buildings.find(
      (bld) => bld.id === buildingId && isUnitProductionBuilding(bld.type) && bld.hp > 0
    );
    const hasAnything = Boolean(b && (b.rallyPoint || (b.patrolRallyPoints && b.patrolRallyPoints.length > 0)));
    if (!b || !hasAnything) return false;
    b.rallyPoint = null;
    b.patrolRallyPoints = [];
    if (this.rallyPointSourceId === buildingId) {
      this.rallyPointSourceId = null;
      this.rallyPlacementMode = null;
      this.patrolDraftPoints = [];
    }
    sound.playSelect();
    this.refreshCanvasCursor();
    this.syncUIState();
    return true;
  }

  /**
   * Automatically dispatches a newly produced military unit according to its building's configuration:
   * - Multi-point Patrol Route (>= 2 points): unit marches to Point A, then continuously patrols A -> B -> C -> D -> A.
   * - Classic Rally Point (single point): unit attack-moves to the rally point and guards there.
   */
  private dispatchUnitToBuildingPatrolRally(ant: AntEntity, building: BuildingEntity): void {
    if (!isUnitProductionBuilding(building.type)) return;

    const unitIdx = Math.max(0, building.spawnedUnitIds.length - 1);
    const spreadAngle = (unitIdx * 2.39996) % (Math.PI * 2); // golden angle
    const spreadRadius = unitIdx === 0 ? 0 : Math.min(26, 10 + (unitIdx % 4) * 5);

    // 1. Multi-point Patrol Route (strictly requires >= 2 waypoints: A -> B -> C -> D -> A)
    if (building.patrolRallyPoints && building.patrolRallyPoints.length >= 2) {
      const patrolWaypoints = building.patrolRallyPoints.map((pt) =>
        getWalkableTarget(
          pt.x + Math.cos(spreadAngle) * spreadRadius,
          pt.y + Math.sin(spreadAngle) * spreadRadius,
          ant.radius,
          this.mapTiles
        )
      );
      ant.hasManualOrder = true;
      ant.orderQueue = [];
      this.executeAntOrder(ant, {
        type: 'patrol',
        targetPos: patrolWaypoints[0],
        patrolWaypoints,
        description: `Patrouille (${patrolWaypoints.length} pts)`,
      });
      return;
    }

    // 2. Classic Rally Point (single point: attack-move and guard at destination)
    if (building.rallyPoint) {
      const distFromBld = Math.hypot(
        building.rallyPoint.x - building.worldX,
        building.rallyPoint.y - building.worldY
      );
      if (distFromBld < 10) return;
      const targetPos = getWalkableTarget(
        building.rallyPoint.x + Math.cos(spreadAngle) * spreadRadius,
        building.rallyPoint.y + Math.sin(spreadAngle) * spreadRadius,
        ant.radius,
        this.mapTiles
      );
      ant.hasManualOrder = true;
      ant.orderQueue = [];
      this.executeAntOrder(ant, {
        type: 'attack_move',
        targetPos,
        description: 'Ralliement',
      });
    }
  }

  // Events & Controls
  private bindEvents() {
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', () => this.handleResize());
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.applyCanvasCursor('default');

    this.canvas.addEventListener('mousedown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      this.mouseX = screenX;
      this.mouseY = screenY;
      const worldPos = this.screenToWorld(screenX, screenY);

      if (e.button === 0) {
        if (this.supportLinkSourceId) {
          const clickedBld = this.pickSupportLinkTarget(screenX, screenY, worldPos, 14, 28);
          if (clickedBld && clickedBld.id !== this.supportLinkSourceId) {
            this.toggleSupportBuildingLink(this.supportLinkSourceId, clickedBld.id);
          } else {
            this.cancelSupportLinkMode();
          }
          return;
        }

        if (this.rallyPointSourceId) {
          if (this.rallyPlacementMode === 'patrol') {
            this.addPatrolRallyWaypoint(this.rallyPointSourceId, worldPos.x, worldPos.y);
          } else {
            this.setBuildingRallyPoint(this.rallyPointSourceId, worldPos.x, worldPos.y);
          }
          return;
        }

        if (this.buildMode) {
          const tile = this.getTileAtWorld(worldPos.x, worldPos.y);
          if (tile) {
            this.orderQueenToBuild(this.buildMode, tile.col, tile.row, e.shiftKey || this.isShiftActive);
          }
          return;
        }

        if (this.commandCursor) {
          const mode = this.commandCursor;
          const shift = e.shiftKey || this.isShiftActive;
          let handled = true;
          if (mode === 'attack_move') {
            this.issueAttackMoveOrder(worldPos.x, worldPos.y, shift);
          } else if (mode === 'patrol') {
            this.issuePatrolOrder(worldPos.x, worldPos.y, shift);
          } else if (mode === 'move') {
            this.issueMoveDisengageOrder(worldPos.x, worldPos.y, shift);
          } else if (mode === 'break_wall') {
            handled = this.issueBreakWallOrder(worldPos.x, worldPos.y, shift);
          }
          if (handled && !shift) {
            this.commandCursor = null;
            this.refreshCanvasCursor();
            this.syncUIState();
          }
          return;
        }

        this.isMouseDownLeft = true;
        this.boxSelectStart = { x: worldPos.x, y: worldPos.y, screenX, screenY };
      } else if (e.button === 1) {
        e.preventDefault();
        this.isMouseDownMiddle = true;
        this.middlePanStart = { mouseX: screenX, mouseY: screenY, camX: this.cameraX, camY: this.cameraY };
        this.applyCanvasCursor('grabbing');
      } else if (e.button === 2) {
        if (this.rallyPointSourceId && this.rallyPlacementMode === 'patrol' && this.patrolDraftPoints.length >= 2) {
          this.finishPatrolRallyMode();
          return;
        }
        if (this.buildMode || this.commandCursor || this.supportLinkSourceId || this.rallyPointSourceId) {
          this.cancelBuildMode();
          return;
        }
        this.rightDragStart = {
          mouseX: screenX,
          mouseY: screenY,
          camX: this.cameraX,
          camY: this.cameraY,
          shiftKey: e.shiftKey,
          isDragging: false,
        };
      }
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
      this.mouseY = e.clientY - rect.top;

      if (this.isMouseDownMiddle && this.middlePanStart) {
        const dx = (this.mouseX - this.middlePanStart.mouseX) / this.cameraZoom;
        const dy = (this.mouseY - this.middlePanStart.mouseY) / this.cameraZoom;
        this.cameraX = this.middlePanStart.camX - dx;
        this.cameraY = this.middlePanStart.camY - dy;
        this.clampCamera();
        this.applyCanvasCursor('grabbing');
        return;
      }

      if (this.rightDragStart) {
        const moveDist = Math.hypot(
          this.mouseX - this.rightDragStart.mouseX,
          this.mouseY - this.rightDragStart.mouseY
        );
        if (!this.rightDragStart.isDragging && moveDist > 12) {
          this.rightDragStart.isDragging = true;
          this.applyCanvasCursor('grabbing');
        }
        if (this.rightDragStart.isDragging) {
          const dx = (this.mouseX - this.rightDragStart.mouseX) / this.cameraZoom;
          const dy = (this.mouseY - this.rightDragStart.mouseY) / this.cameraZoom;
          this.cameraX = this.rightDragStart.camX - dx;
          this.cameraY = this.rightDragStart.camY - dy;
          this.clampCamera();
        }
        return;
      }

      if (this.isMouseDownLeft && this.boxSelectStart) {
        // Immediate 2D overlay redraw while dragging marquee so box selection feels 0ms responsive
        if (this.threeRenderer && this.isRunning && !this.isPaused) {
          this.render3DTacticalOverlay(this.ctx, this.viewWidth, this.viewHeight, null);
        }
        return;
      }

      if (e.target === this.canvas) {
        this.updateHoverAndCursor(this.mouseX, this.mouseY);
      }
    });

    this.canvas.addEventListener('mouseleave', () => {
      if (!this.isMouseDownLeft) {
        this.hoveredAntId = null;
        this.hoveredBuildingId = null;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.isMouseDownLeft && this.boxSelectStart) {
        const rect = this.canvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;
        this.mouseX = screenX;
        this.mouseY = screenY;
        const worldPos = this.screenToWorld(screenX, screenY);

        const startScreenX = this.boxSelectStart.screenX;
        const startScreenY = this.boxSelectStart.screenY;
        const dragDist = Math.hypot(screenX - startScreenX, screenY - startScreenY);

        if (dragDist > 6) {
          // Deterministic Screen-Space Circle-vs-Rect Marquee Box Selection
          this.selectBoxScreen(startScreenX, startScreenY, screenX, screenY, e.shiftKey);
          this.syncUIState();
        } else {
          // Deterministic RTS Single-Click Selection on PC:
          // 1. Units ALWAYS have priority over buildings (3D projected capsule hit-test)
          const clickedAnt = this.pickAntAtScreen(screenX, screenY);

          if (clickedAnt) {
            this.selectedBuilding = null;
            const now = performance.now();
            const isDoubleClick = this.lastClickedAntId === clickedAnt.id && (now - this.lastClickTime < 360);
            this.lastClickTime = now;
            this.lastClickedAntId = clickedAnt.id;

            if (isDoubleClick || e.ctrlKey || e.metaKey) {
              // Double-click or Ctrl+Click selects all units of same caste (StarCraft II standard!)
              this.selectAllOfCaste(clickedAnt.caste, e.shiftKey);
            } else {
              if (e.shiftKey) {
                clickedAnt.selected = !clickedAnt.selected;
              } else {
                this.ants.forEach((a) => (a.selected = a.id === clickedAnt.id));
              }
              sound.playSelect();
              this.syncUIState();
            }
          } else {
            // 2. Check if clicked directly on a building (tight 6px padding so adjacent tiles/ground aren't stolen)
            const clickedBld = this.getBuildingAtWorld(worldPos.x, worldPos.y, 6);
            if (clickedBld) {
              this.selectedBuilding = clickedBld;
              this.ants.forEach((a) => (a.selected = false));
              sound.playSelect();
              this.syncUIState();
            } else if (!e.shiftKey) {
              // 3. Clicked empty ground: cleanly deselect (Right-Click issues move/attack orders on PC!)
              this.selectedBuilding = null;
              this.ants.forEach((a) => (a.selected = false));
              this.syncUIState();
            }
          }
        }

        this.boxSelectStart = null;
        this.isMouseDownLeft = false;
        this.updateHoverAndCursor(screenX, screenY);
      }
      if (e.button === 1) {
        this.isMouseDownMiddle = false;
        this.middlePanStart = null;
        this.refreshCanvasCursor();
      }
      if (e.button === 2 && this.rightDragStart) {
        const dragInfo = this.rightDragStart;
        this.rightDragStart = null;
        this.refreshCanvasCursor();

        if (!dragInfo.isDragging) {
          const rect = this.canvas.getBoundingClientRect();
          const screenX = e.clientX - rect.left;
          const screenY = e.clientY - rect.top;
          const worldPos = this.screenToWorld(screenX, screenY);
          this.issueOrderAtWorld(worldPos.x, worldPos.y, dragInfo.shiftKey || e.shiftKey);
        }
      }
    });

    this.canvas.addEventListener('dblclick', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;

      const clickedAnt = this.pickAntAtScreen(screenX, screenY, 4);
      if (clickedAnt) {
        this.selectAllOfCaste(clickedAnt.caste, e.shiftKey);
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = 0.12 * (this.settings?.zoomSensitivity ?? 1);
      const zoomFactor = e.deltaY < 0 ? 1 + step : 1 / (1 + step);
      this.setZoom(this.cameraZoom * zoomFactor, this.mouseX, this.mouseY);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }

      this.keysHeld.add(e.code);

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.isShiftActive = true;
      }

      if (this.isPaused || !this.isRunning) return;

      const handled = this.handleHotKey(e.code, {
        shiftKey: e.shiftKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
      });
      const kb = this.settings?.keybinds ?? DEFAULT_KEYBINDS;
      if (
        handled &&
        (e.code === 'Space' ||
          e.code === 'Backquote' ||
          e.code === 'F1' ||
          e.code === 'F2' ||
          e.code === 'Tab' ||
          e.code === kb.selectQueen ||
          e.code === kb.selectQueenAlt ||
          e.code === kb.cycleSubgroup ||
          (e.shiftKey && /^Digit[0-9]$/.test(e.code)) ||
          e.ctrlKey ||
          e.metaKey)
      ) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysHeld.delete(e.code);

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.isShiftActive = false;
      }
    });

    window.addEventListener('blur', () => {
      this.keysHeld.clear();
      this.isShiftActive = false;
      this.isMouseDownLeft = false;
      this.isMouseDownMiddle = false;
      this.rightDragStart = null;
      this.boxSelectStart = null;
      this.hoveredAntId = null;
      this.hoveredBuildingId = null;
      this.touchStartPos = null;
      this.touchPanStart = null;
      this.applyCanvasCursor('default');
    });

    // Touch event handling for mobile devices
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();

      if (e.touches.length === 1) {
        const t = e.touches[0];
        const screenX = t.clientX - rect.left;
        const screenY = t.clientY - rect.top;
        const worldPos = this.screenToWorld(screenX, screenY);

        this.touchStartPos = { screenX, screenY, worldX: worldPos.x, worldY: worldPos.y };
        this.touchStartTime = performance.now();
        this.isTouchDragging = false;
        this.mouseX = screenX;
        this.mouseY = screenY;

        const isTargetingMode = Boolean(
          this.supportLinkSourceId || this.rallyPointSourceId || this.buildMode || this.commandCursor
        );
        if (isTargetingMode) {
          // Allow pan fallback only after clear drag, never start box-selection while placing a link/rally/building
          this.touchPanStart = { screenX, screenY, camX: this.cameraX, camY: this.cameraY };
          this.isMouseDownLeft = false;
          this.boxSelectStart = null;
        } else if (this.touchMode === 'pan') {
          this.touchPanStart = { screenX, screenY, camX: this.cameraX, camY: this.cameraY };
        } else if (this.touchMode === 'select') {
          this.isMouseDownLeft = true;
          this.boxSelectStart = { x: worldPos.x, y: worldPos.y, screenX, screenY };
        } else {
          // 'action' mode: initialize pan fallback in case user drags
          this.touchPanStart = { screenX, screenY, camX: this.cameraX, camY: this.cameraY };
        }
      } else if (e.touches.length === 2) {
        // Multi-touch pinch zoom & 2-finger pan
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const center = {
          x: (t0.clientX + t1.clientX) / 2 - rect.left,
          y: (t0.clientY + t1.clientY) / 2 - rect.top,
        };

        this.lastPinchDistance = dist;
        this.lastPinchCenter = center;
        this.touchPanStart = { screenX: center.x, screenY: center.y, camX: this.cameraX, camY: this.cameraY };

        // Cancel any box selection
        this.isMouseDownLeft = false;
        this.boxSelectStart = null;
        this.isTouchDragging = true;
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();

      if (e.touches.length === 2 && this.lastPinchDistance && this.lastPinchCenter) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        const center = {
          x: (t0.clientX + t1.clientX) / 2 - rect.left,
          y: (t0.clientY + t1.clientY) / 2 - rect.top,
        };

        // Pinch zoom
        const scaleDelta = dist / this.lastPinchDistance;
        if (Math.abs(scaleDelta - 1.0) > 0.01) {
          this.setZoom(this.cameraZoom * scaleDelta, center.x, center.y);
          this.lastPinchDistance = dist;
        }

        // Two-finger pan
        if (this.touchPanStart) {
          const dx = (center.x - this.touchPanStart.screenX) / this.cameraZoom;
          const dy = (center.y - this.touchPanStart.screenY) / this.cameraZoom;
          this.cameraX = this.touchPanStart.camX - dx;
          this.cameraY = this.touchPanStart.camY - dy;
          this.clampCamera();
        }
        this.lastPinchCenter = center;
      } else if (e.touches.length === 1 && this.touchStartPos) {
        const t = e.touches[0];
        const screenX = t.clientX - rect.left;
        const screenY = t.clientY - rect.top;
        this.mouseX = screenX;
        this.mouseY = screenY;

        const isTargetingMode = Boolean(
          this.supportLinkSourceId || this.rallyPointSourceId || this.buildMode || this.commandCursor
        );
        const moveDist = Math.hypot(screenX - this.touchStartPos.screenX, screenY - this.touchStartPos.screenY);
        if (moveDist > (isTargetingMode ? 18 : 10)) {
          this.isTouchDragging = true;
        }

        if (!isTargetingMode && this.touchMode === 'select' && this.boxSelectStart) {
          // Drawing selection box on canvas
        } else if (
          (this.touchMode === 'pan' && (!isTargetingMode || this.isTouchDragging)) ||
          ((this.touchMode === 'action' || isTargetingMode) && this.isTouchDragging)
        ) {
          // Smooth 1-finger camera drag
          if (this.touchPanStart) {
            const dx = (screenX - this.touchPanStart.screenX) / this.cameraZoom;
            const dy = (screenY - this.touchPanStart.screenY) / this.cameraZoom;
            this.cameraX = this.touchPanStart.camX - dx;
            this.cameraY = this.touchPanStart.camY - dy;
            this.clampCamera();
          }
        }
      }
    }, { passive: false });

    const handleTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();

      if (e.touches.length === 0) {
        const duration = performance.now() - this.touchStartTime;
        const isTargetingMode = Boolean(
          this.supportLinkSourceId || this.rallyPointSourceId || this.buildMode || this.commandCursor
        );
        const maxTapDuration = isTargetingMode ? 550 : 380;

        if (e.type !== 'touchcancel' && !this.isTouchDragging && duration < maxTapDuration && this.touchStartPos) {
          this.handleTouchTapAtScreen(this.touchStartPos.screenX, this.touchStartPos.screenY);
        } else if (!isTargetingMode && this.touchMode === 'select' && this.boxSelectStart) {
          this.selectBoxScreen(
            this.boxSelectStart.screenX,
            this.boxSelectStart.screenY,
            this.mouseX,
            this.mouseY,
            false
          );
          this.syncUIState();
        }

        // Reset touch state
        this.touchStartPos = null;
        this.isTouchDragging = false;
        this.touchPanStart = null;
        this.lastPinchDistance = null;
        this.lastPinchCenter = null;
        this.boxSelectStart = null;
        this.isMouseDownLeft = false;
      } else if (e.touches.length === 1) {
        // One touch left from pinch
        const t = e.touches[0];
        const screenX = t.clientX - rect.left;
        const screenY = t.clientY - rect.top;
        this.touchPanStart = { screenX, screenY, camX: this.cameraX, camY: this.cameraY };
        this.lastPinchDistance = null;
        this.lastPinchCenter = null;
      }
    };

    this.canvas.addEventListener('touchend', handleTouchEnd, { passive: false });
    this.canvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });
  }

  /**
   * Executes a single-finger touch tap at canvas-relative CSS coordinates.
   * Extracted as a public method so Android touch flows (Support Link, Patrol Rally, Build, Select)
   * share one unified priority order and are directly testable.
   */
  public handleTouchTapAtScreen(screenX: number, screenY: number): void {
    const worldPos = this.screenToWorld(screenX, screenY);

    // 0. HIGHEST PRIORITY: Support Bastion link mode on touch/Android
    if (this.supportLinkSourceId) {
      const clickedBld = this.pickSupportLinkTarget(screenX, screenY, worldPos, 26, 42);
      if (clickedBld && clickedBld.id !== this.supportLinkSourceId) {
        this.toggleSupportBuildingLink(this.supportLinkSourceId, clickedBld.id);
      } else {
        this.cancelSupportLinkMode();
      }
      return;
    }

    // 0b. Classic Rally or Multi-Point Patrol placement mode for unit production buildings
    if (this.rallyPointSourceId) {
      if (this.rallyPlacementMode === 'patrol') {
        this.addPatrolRallyWaypoint(this.rallyPointSourceId, worldPos.x, worldPos.y);
      } else {
        this.setBuildingRallyPoint(this.rallyPointSourceId, worldPos.x, worldPos.y);
      }
      return;
    }

    if (this.buildMode) {
      const tile = this.getTileAtWorld(worldPos.x, worldPos.y);
      if (tile) {
        this.orderQueenToBuild(this.buildMode, tile.col, tile.row, this.isShiftActive);
      }
      return;
    }

    if (this.commandCursor) {
      const mode = this.commandCursor;
      let handled = true;
      if (mode === 'attack_move') {
        this.issueAttackMoveOrder(worldPos.x, worldPos.y, this.isShiftActive);
      } else if (mode === 'patrol') {
        this.issuePatrolOrder(worldPos.x, worldPos.y, this.isShiftActive);
      } else if (mode === 'move') {
        this.issueMoveDisengageOrder(worldPos.x, worldPos.y, this.isShiftActive);
      } else if (mode === 'break_wall') {
        handled = this.issueBreakWallOrder(worldPos.x, worldPos.y, this.isShiftActive);
      }
      if (handled && !this.isShiftActive) {
        this.commandCursor = null;
        this.refreshCanvasCursor();
        this.syncUIState();
      }
      return;
    }

    // 1. Building tap with generous 24px thumb padding
    const clickedBld = this.getBuildingAtWorld(worldPos.x, worldPos.y, 24);
    if (clickedBld) {
      this.selectedBuilding = clickedBld;
      // CRITICAL: Deselect all ants! Never move Queen or combat units when tapping a building!
      this.ants.forEach((a) => (a.selected = false));
      sound.playSelect();
      this.syncUIState();
      return;
    }

    if (this.touchMode === 'select') {
      const tappedAnt = this.pickAntAtScreen(screenX, screenY, 10);
      if (tappedAnt) {
        this.selectedBuilding = null;
        this.ants.forEach((a) => (a.selected = a.id === tappedAnt.id));
        sound.playSelect();
        this.syncUIState();
      } else {
        this.selectedBuilding = null;
        this.ants.forEach((a) => (a.selected = false));
        this.syncUIState();
      }
      return;
    }

    // 'action' mode tap: check if an ant was tapped directly
    const clickedAnt = this.pickAntAtScreen(screenX, screenY, 10);
    if (clickedAnt) {
      const now = performance.now();
      const isDoubleTap = this.lastTapAntId === clickedAnt.id && (now - this.lastTapAntTime < 380);
      this.lastTapAntTime = now;
      this.lastTapAntId = clickedAnt.id;

      if (isDoubleTap) {
        // Double tap selects all units of same caste
        this.selectAllOfCaste(clickedAnt.caste, false);
        return;
      }

      const selectedCount = this.ants.filter((a) => a.selected).length;
      if (selectedCount === 0) {
        this.ants.forEach((a) => (a.selected = a.id === clickedAnt.id));
        this.selectedBuilding = null;
        sound.playSelect();
        this.syncUIState();
        return;
      }
    }

    // Otherwise execute move / attack / dig action
    this.selectedBuilding = null;
    this.handleRightClick(worldPos.x, worldPos.y);
  }

  public setTouchMode(mode: 'action' | 'select' | 'pan') {
    this.touchMode = mode;
  }

  public zoomIn() {
    this.setZoom(this.cameraZoom * 1.25, this.viewWidth / 2, this.viewHeight / 2);
  }

  public zoomOut() {
    this.setZoom(this.cameraZoom * 0.8, this.viewWidth / 2, this.viewHeight / 2);
  }

  public getCameraViewPreset(): CameraViewPreset {
    return this.threeRenderer?.getCameraViewPreset() ?? 'tactical';
  }

  public toggleCameraViewPreset(): CameraViewPreset {
    return this.threeRenderer?.toggleCameraViewPreset() ?? 'tactical';
  }

  public async loadCustom3DModel(key: string, url: string, targetHeight?: number): Promise<void> {
    if (!this.threeRenderer) return;
    await this.threeRenderer.loadCustomGlbModel(key, url, targetHeight);
  }

  public setZoom(newZoom: number, focalX: number = this.viewWidth / 2, focalY: number = this.viewHeight / 2) {
    const maxZoom = this.is3DEnabled ? 2.2 : 1.6;
    const clampedZoom = Math.max(0.45, Math.min(maxZoom, newZoom));
    const worldBefore = this.screenToWorld(focalX, focalY);

    this.cameraZoom = clampedZoom;
    const worldAfter = this.screenToWorld(focalX, focalY);

    this.cameraX += (worldBefore.x - worldAfter.x);
    this.cameraY += (worldBefore.y - worldAfter.y);
    this.clampCamera();
  }

  public screenToWorld(sx: number, sy: number): { x: number; y: number } {
    if (this.threeRenderer) {
      this.threeRenderer.updateCameraImmediate(
        this.cameraX,
        this.cameraY,
        this.cameraZoom,
        this.viewWidth,
        this.viewHeight
      );
      return this.threeRenderer.screenToWorld(sx, sy);
    }
    return {
      x: this.cameraX + sx / this.cameraZoom,
      y: this.cameraY + sy / this.cameraZoom,
    };
  }

  public worldToScreen(wx: number, wy: number, heightY: number = 0): { x: number; y: number } {
    if (this.threeRenderer) {
      this.threeRenderer.updateCameraImmediate(
        this.cameraX,
        this.cameraY,
        this.cameraZoom,
        this.viewWidth,
        this.viewHeight
      );
      const p = this.threeRenderer.worldToScreen(wx, wy, heightY);
      return { x: p.x, y: p.y };
    }
    return {
      x: (wx - this.cameraX) * this.cameraZoom,
      y: (wy - this.cameraY) * this.cameraZoom,
    };
  }

  private clampCamera() {
    const visibleW = this.viewWidth / this.cameraZoom;
    const visibleH = this.viewHeight / this.cameraZoom;
    const maxCamX = Math.max(0, this.worldWidth - visibleW);
    // Allow scrolling 3.5+ blocks past the bottom edge so the bottom HUD never obscures the lower map rows
    const maxCamY = Math.max(0, this.worldHeight + CAMERA_BOTTOM_HUD_PADDING - visibleH);
    this.cameraX = Math.max(0, Math.min(maxCamX, this.cameraX));
    this.cameraY = Math.max(0, Math.min(maxCamY, this.cameraY));
  }

  public centerOnQueen() {
    const queen = this.ants.find((a) => a.caste === 'queen');
    if (queen) {
      this.cameraX = queen.x - (this.viewWidth / 2) / this.cameraZoom;
      this.cameraY = queen.y - (this.viewHeight / 2) / this.cameraZoom;
      this.clampCamera();
    }
  }

  public centerOnArmy() {
    // Strictly player combat army (soldiers, spitters, titans) — excludes Queen, workers & Defense Nest guards
    const combatAnts = this.ants.filter(
      (a) =>
        (a.caste === 'soldier' || a.caste === 'spitter' || a.caste === 'titan') &&
        this.isPlayerOwnedAnt(a) &&
        a.hp > 0
    );
    if (combatAnts.length > 0) {
      const avgX = combatAnts.reduce((sum, a) => sum + a.x, 0) / combatAnts.length;
      const avgY = combatAnts.reduce((sum, a) => sum + a.y, 0) / combatAnts.length;
      this.centerOn(avgX, avgY);
    } else {
      this.centerOnQueen();
    }
  }

  public centerOn(x: number, y: number) {
    this.cameraX = x - (this.viewWidth / 2) / this.cameraZoom;
    this.cameraY = y - (this.viewHeight / 2) / this.cameraZoom;
    this.clampCamera();
  }

  public panCamera(dx: number, dy: number) {
    this.cameraX += dx / this.cameraZoom;
    this.cameraY += dy / this.cameraZoom;
    this.clampCamera();
  }

  public selectCaste(caste: AntCaste, addToSelection: boolean = false) {
    return this.selectAllOfCaste(caste, addToSelection);
  }

  public selectQueen(centerCamera: boolean = false): boolean {
    const isPlayerUnit = (ant: AntEntity) =>
      this.gameMode === 'waves' || !ant.team || ant.team === this.playerTeam;
    const queen = this.ants.find((a) => a.caste === 'queen' && isPlayerUnit(a) && a.hp > 0) ||
      this.ants.find((a) => a.caste === 'queen' && a.hp > 0);
    if (!queen) return false;
    this.selectedBuilding = null;
    this.ants.forEach((a) => {
      a.selected = a.id === queen.id;
    });
    if (centerCamera) {
      this.centerOn(queen.x, queen.y);
    }
    sound.playSelect();
    this.syncUIState();
    return true;
  }

  public centerOnCaste(caste: AntCaste): boolean {
    const isPlayerUnit = (ant: AntEntity) =>
      this.gameMode === 'waves' || !ant.team || ant.team === this.playerTeam;
    const units = this.ants.filter((a) => a.caste === caste && isPlayerUnit(a) && a.hp > 0);
    if (units.length === 0) return false;
    const avgX = units.reduce((sum, a) => sum + a.x, 0) / units.length;
    const avgY = units.reduce((sum, a) => sum + a.y, 0) / units.length;
    this.centerOn(avgX, avgY);
    return true;
  }

  public centerOnSelection(): boolean {
    const selected = this.ants.filter((a) => a.selected && a.hp > 0);
    if (selected.length > 0) {
      const avgX = selected.reduce((sum, a) => sum + a.x, 0) / selected.length;
      const avgY = selected.reduce((sum, a) => sum + a.y, 0) / selected.length;
      this.centerOn(avgX, avgY);
      return true;
    }
    if (this.selectedBuilding) {
      this.centerOn(this.selectedBuilding.worldX, this.selectedBuilding.worldY);
      return true;
    }
    this.centerOnQueen();
    return false;
  }

  public stopSelectedUnits(): number {
    let count = 0;
    for (const ant of this.ants) {
      if (!ant.selected || ant.hp <= 0) continue;
      if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
        this.cancelQueenPendingBuilds(ant);
      }
      ant.targetPos = null;
      ant.targetEntityId = null;
      ant.targetTileKey = null;
      ant.orderQueue = [];
      ant.hasManualOrder = false;
      ant.commandMode = 'auto';
      ant.patrolOrigin = null;
      ant.patrolTarget = null;
      ant.patrolWaypoints = null;
      ant.patrolWaypointIndex = 0;
      ant.activeBuildId = null;
      ant.state = 'idle';
      ant.vx = 0;
      ant.vy = 0;
      count++;
    }
    if (count > 0) {
      const selected = this.ants.filter((a) => a.selected && a.hp > 0);
      const avgX = selected.reduce((sum, a) => sum + a.x, 0) / selected.length;
      const avgY = selected.reduce((sum, a) => sum + a.y, 0) / selected.length;
      this.beacons.push({
        x: avgX,
        y: avgY,
        type: 'rally',
        life: 0.45,
      });
      sound.playSelect();
      this.syncUIState();
    }
    return count;
  }

  /**
   * StarCraft II Hold Position [H]: units stay anchored at their current spot and only fire/strike enemies within weapon range
   */
  public holdPositionSelectedUnits(): number {
    let count = 0;
    for (const ant of this.ants) {
      if (!ant.selected || ant.hp <= 0) continue;
      if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
        this.cancelQueenPendingBuilds(ant);
      }
      ant.targetPos = null;
      ant.targetEntityId = null;
      ant.targetTileKey = null;
      ant.orderQueue = [];
      ant.hasManualOrder = true;
      ant.commandMode = 'hold';
      ant.patrolOrigin = null;
      ant.patrolTarget = null;
      ant.patrolWaypoints = null;
      ant.patrolWaypointIndex = 0;
      ant.activeBuildId = null;
      ant.state = 'idle';
      ant.vx = 0;
      ant.vy = 0;
      count++;
    }
    if (count > 0) {
      sound.playCommand();
      this.syncUIState();
    }
    return count;
  }

  /**
   * StarCraft II Strict Move / Disengage [M / Right-Click ground]:
   * Forces ALL selected units (even those locked in combat or assigned to buildings) to disengage immediately and move to destination.
   */
  public issueMoveDisengageOrder(worldX: number, worldY: number, isShift?: boolean): number {
    const selectedAnts = this.ants.filter((a) => a.selected && a.hp > 0);
    if (selectedAnts.length === 0) return 0;

    const shiftHeld = Boolean(
      isShift ?? (this.isShiftActive || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))
    );

    if (!shiftHeld) {
      for (const ant of selectedAnts) {
        ant.orderQueue = [];
        if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
          this.cancelQueenPendingBuilds(ant);
        }
      }
    }

    sound.playCommand();
    this.beacons.push({ x: worldX, y: worldY, type: 'gather', life: 0.9 });

    const count = selectedAnts.length;
    selectedAnts.forEach((ant, idx) => {
      const destPos = this.computeFormationDestination(worldX, worldY, idx, count, ant.radius);
      const order: AntOrder = {
        type: 'move',
        targetPos: destPos,
        description: 'Déplacement / Dégager',
      };
      const isBusy =
        ant.state !== 'idle' ||
        ant.targetPos !== null ||
        ant.targetTileKey !== null ||
        ant.targetEntityId !== null ||
        (ant.orderQueue && ant.orderQueue.length > 0);

      if (shiftHeld && isBusy) {
        ant.orderQueue = ant.orderQueue || [];
        ant.orderQueue.push(order);
      } else {
        this.executeAntOrder(ant, order);
      }
    });
    if (!shiftHeld) this.commandCursor = null;
    this.syncUIState();
    return count;
  }

  /**
   * StarCraft II Attack-Move [Q / AZERTY A]: marches toward target and auto-engages enemies encountered along the way
   */
  public issueAttackMoveOrder(worldX: number, worldY: number, isShift?: boolean): number {
    const selectedAnts = this.ants.filter((a) => a.selected && a.hp > 0);
    if (selectedAnts.length === 0) return 0;

    const shiftHeld = Boolean(
      isShift ?? (this.isShiftActive || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))
    );

    if (!shiftHeld) {
      for (const ant of selectedAnts) {
        ant.orderQueue = [];
        if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
          this.cancelQueenPendingBuilds(ant);
        }
      }
    }

    sound.playCommand();
    this.beacons.push({ x: worldX, y: worldY, type: 'attack', life: 1.0 });

    const count = selectedAnts.length;
    selectedAnts.forEach((ant, idx) => {
      const destPos = this.computeFormationDestination(worldX, worldY, idx, count, ant.radius);
      const order: AntOrder = {
        type: 'attack_move',
        targetPos: destPos,
        description: 'Attaque-Mouvement',
      };
      const isBusy =
        ant.state !== 'idle' ||
        ant.targetPos !== null ||
        ant.targetTileKey !== null ||
        ant.targetEntityId !== null ||
        (ant.orderQueue && ant.orderQueue.length > 0);

      if (shiftHeld && isBusy) {
        ant.orderQueue = ant.orderQueue || [];
        ant.orderQueue.push(order);
      } else {
        this.executeAntOrder(ant, order);
      }
    });
    if (!shiftHeld) this.commandCursor = null;
    this.syncUIState();
    return count;
  }

  /**
   * StarCraft II Patrol [P]: loops between current location and target, attacking threats en route
   */
  public issuePatrolOrder(worldX: number, worldY: number, isShift?: boolean): number {
    const selectedAnts = this.ants.filter((a) => a.selected && a.hp > 0);
    if (selectedAnts.length === 0) return 0;

    const shiftHeld = Boolean(
      isShift ?? (this.isShiftActive || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))
    );

    if (!shiftHeld) {
      for (const ant of selectedAnts) {
        ant.orderQueue = [];
        if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
          this.cancelQueenPendingBuilds(ant);
        }
      }
    }

    sound.playCommand();
    this.beacons.push({ x: worldX, y: worldY, type: 'rally', life: 1.0 });

    const count = selectedAnts.length;
    selectedAnts.forEach((ant, idx) => {
      const destPos = this.computeFormationDestination(worldX, worldY, idx, count, ant.radius);
      const order: AntOrder = {
        type: 'patrol',
        targetPos: destPos,
        patrolOrigin: { x: ant.x, y: ant.y },
        description: 'Patrouille',
      };
      const isBusy =
        ant.state !== 'idle' ||
        ant.targetPos !== null ||
        ant.targetTileKey !== null ||
        ant.targetEntityId !== null ||
        (ant.orderQueue && ant.orderQueue.length > 0);

      if (shiftHeld && isBusy) {
        ant.orderQueue = ant.orderQueue || [];
        ant.orderQueue.push(order);
      } else {
        this.executeAntOrder(ant, order);
      }
    });
    if (!shiftHeld) this.commandCursor = null;
    this.syncUIState();
    return count;
  }

  /**
   * Computes tidy concentric StarCraft-style arrival formation offsets
   */
  private computeFormationDestination(
    worldX: number,
    worldY: number,
    idx: number,
    count: number,
    radius: number
  ): { x: number; y: number } {
    if (count <= 1) {
      return getWalkableTarget(worldX, worldY, radius, this.mapTiles);
    }
    const ring = Math.floor(idx / 8);
    const posInRing = idx % 8;
    const slotsInRing = Math.min(8, count - ring * 8);
    const angle = (posInRing / Math.max(1, slotsInRing)) * Math.PI * 2 + ring * 0.4;
    const dist = Math.min(85, 22 + ring * 24);
    return getWalkableTarget(
      worldX + Math.cos(angle) * dist,
      worldY + Math.sin(angle) * dist,
      radius,
      this.mapTiles
    );
  }

  /**
   * StarCraft II Control Groups (1..9 & 0 — strictly 10 slots max):
   * - Shift+1..0: create or add current selection to group
   * - Ctrl+1..0: replace group with current selection
   * - Alt+1..0: steal selection from other groups and assign
   * Supports both unit squads and individual buildings.
   */
  public assignControlGroup(slot: number, append: boolean = false, steal: boolean = false): number {
    if (!isValidControlGroupSlot(slot)) return 0;
    const selectedIds = this.ants.filter((a) => a.selected && a.hp > 0).map((a) => a.id);

    if (selectedIds.length > 0) {
      delete this.controlGroupBuildings[slot];

      if (steal) {
        for (const key of Object.keys(this.controlGroups)) {
          const s = Number(key);
          if (s !== slot) {
            this.controlGroups[s] = (this.controlGroups[s] || []).filter((id) => !selectedIds.includes(id));
          }
        }
      }

      if (append) {
        const existing = new Set(this.controlGroups[slot] || []);
        for (const id of selectedIds) existing.add(id);
        this.controlGroups[slot] = Array.from(existing);
      } else {
        this.controlGroups[slot] = selectedIds;
      }

      sound.playSelect();
      this.syncUIState();
      return this.controlGroups[slot].length;
    }

    if (this.selectedBuilding && this.selectedBuilding.hp > 0) {
      const buildingId = this.selectedBuilding.id;
      if (steal) {
        for (const key of Object.keys(this.controlGroupBuildings)) {
          const s = Number(key);
          if (s !== slot && this.controlGroupBuildings[s] === buildingId) {
            delete this.controlGroupBuildings[s];
          }
        }
      }
      delete this.controlGroups[slot];
      this.controlGroupBuildings[slot] = buildingId;
      sound.playSelect();
      this.syncUIState();
      return 1;
    }

    return 0;
  }

  public clearControlGroup(slot: number): boolean {
    if (!isValidControlGroupSlot(slot)) return false;
    const hadUnits = (this.controlGroups[slot]?.length || 0) > 0;
    const hadBuilding = Boolean(this.controlGroupBuildings[slot]);
    if (!hadUnits && !hadBuilding) return false;
    delete this.controlGroups[slot];
    delete this.controlGroupBuildings[slot];
    this.syncUIState();
    return true;
  }

  public getControlGroupCounts(): Record<number, number> {
    const aliveIds = new Set(this.ants.filter((a) => a.hp > 0).map((a) => a.id));
    const aliveBuildingIds = new Set(this.buildings.filter((b) => b.hp > 0).map((b) => b.id));
    const counts: Record<number, number> = {};
    for (const slot of CONTROL_GROUP_SLOTS) {
      const ids = (this.controlGroups[slot] || []).filter((id) => aliveIds.has(id));
      if (ids.length > 0) {
        this.controlGroups[slot] = ids;
        counts[slot] = ids.length;
        continue;
      }
      if (this.controlGroups[slot]) {
        delete this.controlGroups[slot];
      }
      const bId = this.controlGroupBuildings[slot];
      if (bId && aliveBuildingIds.has(bId)) {
        counts[slot] = 1;
      } else if (bId) {
        delete this.controlGroupBuildings[slot];
      }
    }
    return counts;
  }

  public isControlGroupSelected(slot: number): boolean {
    if (!isValidControlGroupSlot(slot)) return false;
    const bId = this.controlGroupBuildings[slot];
    if (bId) {
      return Boolean(this.selectedBuilding && this.selectedBuilding.id === bId && this.selectedBuilding.hp > 0);
    }
    const ids = this.controlGroups[slot];
    if (!ids || ids.length === 0) return false;
    const selectedIds = this.ants.filter((a) => a.selected && a.hp > 0).map((a) => a.id);
    if (selectedIds.length === 0 || selectedIds.length !== ids.length) return false;
    const groupSet = new Set(ids);
    return selectedIds.every((id) => groupSet.has(id));
  }

  public selectControlGroup(slot: number, addToSelection: boolean = false, centerCamera: boolean = false): number {
    if (!isValidControlGroupSlot(slot)) return 0;
    const aliveIds = new Set(this.ants.filter((a) => a.hp > 0).map((a) => a.id));
    const ids = (this.controlGroups[slot] || []).filter((id) => aliveIds.has(id));
    if (ids.length > 0) {
      this.controlGroups[slot] = ids;
      const idSet = new Set(ids);
      this.selectedBuilding = null;
      let count = 0;
      this.ants.forEach((a) => {
        if (idSet.has(a.id)) {
          a.selected = true;
          count++;
        } else if (!addToSelection) {
          a.selected = false;
        }
      });
      if (count > 0) {
        if (centerCamera) this.centerOnSelection();
        sound.playSelect();
        this.syncUIState();
      }
      return count;
    }

    const bId = this.controlGroupBuildings[slot];
    if (bId) {
      const building = this.buildings.find((b) => b.id === bId && b.hp > 0);
      if (building) {
        this.ants.forEach((a) => (a.selected = false));
        this.selectedBuilding = building;
        if (centerCamera) this.centerOnSelection();
        sound.playSelect();
        this.syncUIState();
        return 1;
      }
      delete this.controlGroupBuildings[slot];
    }

    return 0;
  }

  /**
   * StarCraft II [Tab]: cycles through castes inside current selection (or across colony castes)
   */
  public cycleSelectionSubgroup(): boolean {
    const selected = this.ants.filter((a) => a.selected && a.hp > 0);
    const order: AntCaste[] = ['queen', 'titan', 'soldier', 'spitter', 'worker'];
    const presentCastes = order.filter((c) => selected.some((a) => a.caste === c));
    if (presentCastes.length > 1) {
      this.activeSubgroupCasteIndex = (this.activeSubgroupCasteIndex + 1) % presentCastes.length;
      const focusCaste = presentCastes[this.activeSubgroupCasteIndex];
      this.ants.forEach((a) => {
        if (a.selected) a.selected = a.caste === focusCaste;
      });
      sound.playSelect();
      this.syncUIState();
      return true;
    }
    return false;
  }

  public issueOrderAtWorld(worldX: number, worldY: number, isShift?: boolean) {
    const hasSelected = this.ants.some((a) => a.selected && a.hp > 0);
    if (!hasSelected) {
      const queen = this.getPlayerQueen();
      if (queen) queen.selected = true;
    }
    if (this.commandCursor === 'attack_move') {
      this.issueAttackMoveOrder(worldX, worldY, isShift);
      if (!isShift) this.commandCursor = null;
      this.syncUIState();
      return;
    }
    if (this.commandCursor === 'patrol') {
      this.issuePatrolOrder(worldX, worldY, isShift);
      if (!isShift) this.commandCursor = null;
      this.syncUIState();
      return;
    }
    if (this.commandCursor === 'move') {
      this.issueMoveDisengageOrder(worldX, worldY, isShift);
      if (!isShift) this.commandCursor = null;
      this.syncUIState();
      return;
    }
    if (this.commandCursor === 'break_wall') {
      const ok = this.issueBreakWallOrder(worldX, worldY, isShift);
      if (ok && !isShift) {
        this.commandCursor = null;
        this.refreshCanvasCursor();
      }
      this.syncUIState();
      return;
    }
    this.handleRightClick(worldX, worldY, isShift);
  }

  public handleHotKey(
    code: string,
    opts: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}
  ): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const isDoubleTap = this.lastHotkeyCode === code && now - this.lastHotkeyTime < 380;
    this.lastHotkeyCode = code;
    this.lastHotkeyTime = now;

    // StarCraft II Control Group Assignment (10 slots max: 1..9 & 0)
    // Shift+1..0 creates or appends; Ctrl+1..0 replaces; Alt+1..0 steals from other groups.
    const digitMatch = /^Digit([0-9])$/.exec(code);
    if (digitMatch && (opts.ctrlKey || opts.metaKey || opts.altKey)) {
      const slot = Number(digitMatch[1]);
      this.assignControlGroup(slot, !!opts.shiftKey, !!opts.altKey);
      return true;
    }
    if (digitMatch && opts.shiftKey) {
      const slot = Number(digitMatch[1]);
      this.assignControlGroup(slot, true, false);
      return true;
    }

    if (opts.ctrlKey || opts.metaKey || opts.altKey) return false;

    const kb = this.settings?.keybinds ?? DEFAULT_KEYBINDS;

    // StarCraft II Attack-Move
    if (code === kb.attackMove) {
      this.setCommandCursor('attack_move');
      return true;
    }

    // StarCraft II Move / Disengage
    if (code === kb.moveDisengage) {
      this.setCommandCursor('move');
      return true;
    }

    // StarCraft II Patrol
    if (code === kb.patrol) {
      this.setCommandCursor('patrol');
      return true;
    }

    // StarCraft II Hold Position
    if (code === kb.holdPosition) {
      this.holdPositionSelectedUnits();
      return true;
    }

    // StarCraft II Subgroup Cycle
    if (code === kb.cycleSubgroup) {
      return this.cycleSelectionSubgroup();
    }

    // Enter Break Wall Mode (Queen, Soldiers, Workers)
    if (code === kb.queenBreakWall) {
      this.setCommandCursor('break_wall');
      return true;
    }

    // Stop Selected Units
    if (code === kb.stopUnits) {
      this.stopSelectedUnits();
      return true;
    }

    // Center on Selection / Army
    if (code === kb.centerSelection) {
      this.centerOnSelection();
      return true;
    }

    // Control Groups [1..9 & 0] with automatic fallback to Caste selection [1-4] + double-tap center
    if (digitMatch) {
      const slot = Number(digitMatch[1]);
      const groupCount = this.selectControlGroup(slot, false, isDoubleTap);
      if (groupCount > 0) return true;

      const casteMap: Record<number, AntCaste> = {
        1: 'worker',
        2: 'soldier',
        3: 'spitter',
        4: 'titan',
      };
      const caste = casteMap[slot];
      if (caste) {
        this.selectCaste(caste, false);
        if (isDoubleTap) this.centerOnCaste(caste);
        return true;
      }
      return true;
    }

    // Select All Army (double-tap centers on army)
    if (code === kb.selectAllArmy || code === 'F2') {
      this.selectAllArmy();
      if (isDoubleTap) this.centerOnArmy();
      return true;
    }

    // Instant Select & Center Queen
    if (code === 'F1' || code === kb.selectQueen || code === kb.selectQueenAlt) {
      this.selectQueen(true);
      return true;
    }

    // Building placement hotkeys (dynamically bound from settings)
    const buildHotkeys: Record<string, BuildingType> = {
      [kb.buildHarvester]: 'harvester',
      [kb.buildSoldierChamber]: 'soldier_chamber',
      [kb.buildSpitterDen]: 'spitter_den',
      [kb.buildTitanChamber]: 'titan_chamber',
      [kb.buildDefenseNest]: 'defense_nest',
      [kb.buildTurret]: 'turret',
      [kb.buildMucus]: 'mucus_spreader',
    };
    const buildingType = buildHotkeys[code];
    if (buildingType) {
      const cfg = BUILDING_CONFIGS[buildingType];
      if (this.buildMode === buildingType) {
        this.cancelBuildMode();
      } else if (cfg && this.colonyResources.food >= cfg.costFood) {
        this.setBuildMode(buildingType);
      } else {
        sound.playAlert();
      }
      return true;
    }

    return false;
  }

  public selectAllArmy(centerCamera: boolean = false): number {
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    this.selectedBuilding = null;

    // Strictly combat army units (Soldiers, Spitters, Titans): NEVER Queen, NEVER Workers, NEVER Defense Nest guards
    this.ants.forEach((ant) => {
      if (
        (ant.caste === 'soldier' || ant.caste === 'spitter' || ant.caste === 'titan') &&
        this.isPlayerOwnedAnt(ant) &&
        ant.hp > 0
      ) {
        ant.selected = true;
        sumX += ant.x;
        sumY += ant.y;
        count++;
      } else {
        ant.selected = false;
      }
    });
    if (count > 0) {
      if (centerCamera) {
        this.centerOn(sumX / count, sumY / count);
      }
      sound.playSelect();
    }
    this.syncUIState();
    return count;
  }

  private isPlayerOwnedAnt(ant: AntEntity): boolean {
    return this.gameMode === 'waves' || !ant.team || ant.team === this.playerTeam;
  }

  private makeScreenProjector(): WorldToScreenProjector {
    if (this.threeRenderer) {
      this.threeRenderer.updateCameraImmediate(
        this.cameraX,
        this.cameraY,
        this.cameraZoom,
        this.viewWidth,
        this.viewHeight
      );
      const tr = this.threeRenderer;
      return (wx, wy, heightY) => tr.worldToScreen(wx, wy, heightY);
    }
    const camX = this.cameraX;
    const camY = this.cameraY;
    const zoom = this.cameraZoom;
    return (wx, wy) => ({
      x: (wx - camX) * zoom,
      y: (wy - camY) * zoom,
      visible: true,
    });
  }

  private applyCanvasCursor(kind: GameCursorKind) {
    if (this.currentCanvasCursorKind === kind) return;
    this.currentCanvasCursorKind = kind;
    this.canvas.style.cursor = getGameCursorCss(kind);
  }

  private refreshCanvasCursor() {
    const isPanning = Boolean(this.isMouseDownMiddle || this.rightDragStart?.isDragging);
    const kind = resolveCanvasCursorKind({
      isPanning,
      hasBuildMode: Boolean(this.buildMode),
      commandCursor: this.rallyPointSourceId ? 'patrol' : this.commandCursor,
      hoveringEnemyWithSelection: false,
      hoveringSelectable: Boolean(this.hoveredAntId || this.hoveredBuildingId || this.supportLinkSourceId),
    });
    this.applyCanvasCursor(kind);
  }

  private updateHoverAndCursor(screenX: number, screenY: number) {
    const isPanning = Boolean(this.isMouseDownMiddle || this.rightDragStart?.isDragging);
    if (isPanning) {
      this.applyCanvasCursor('grabbing');
      return;
    }

    const hoveredAnt = this.pickAntAtScreen(screenX, screenY);
    this.hoveredAntId = hoveredAnt ? hoveredAnt.id : null;

    let hoveredBld: BuildingEntity | null = null;
    const worldPos = this.screenToWorld(screenX, screenY);
    if (!hoveredAnt) {
      hoveredBld = this.getBuildingAtWorld(worldPos.x, worldPos.y, 6);
    }
    this.hoveredBuildingId = hoveredBld ? hoveredBld.id : null;

    // Detect if hovering a visible enemy while friendly units are selected -> Attack cursor!
    let hoveringEnemyWithSelection = false;
    if (
      !this.buildMode &&
      !this.commandCursor &&
      !this.supportLinkSourceId &&
      !this.rallyPointSourceId &&
      this.ants.some((a) => a.selected && a.hp > 0)
    ) {
      const project = this.makeScreenProjector();
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0) continue;
        if (this.isFogOfWarEnabled && enemy.fogTarget && !enemy.fogTarget.isVisible) continue;
        const sp = project(enemy.x, enemy.y, 10);
        if (!sp.visible) continue;
        const hitR = Math.max(22, enemy.radius * this.cameraZoom * 1.4);
        if (Math.hypot(sp.x - screenX, sp.y - screenY) <= hitR) {
          hoveringEnemyWithSelection = true;
          break;
        }
      }
    }

    const kind = resolveCanvasCursorKind({
      isPanning: false,
      hasBuildMode: Boolean(this.buildMode),
      commandCursor: this.rallyPointSourceId ? 'patrol' : this.commandCursor,
      hoveringEnemyWithSelection,
      hoveringSelectable: Boolean(hoveredAnt || hoveredBld || this.supportLinkSourceId),
    });
    this.applyCanvasCursor(kind);
  }

  /**
   * Deterministic 3D screen-space capsule unit picker (handles angled perspective accurately).
   */
  public pickAntAtScreen(
    screenX: number,
    screenY: number,
    extraScreenPadding: number = 0
  ): AntEntity | null {
    const project = this.makeScreenProjector();
    return pickUnitAtScreen(
      this.ants,
      screenX,
      screenY,
      this.cameraZoom,
      project,
      (ant) => this.isPlayerOwnedAnt(ant),
      extraScreenPadding
    );
  }

  /**
   * Deterministic screen-space circle-vs-rect marquee selection.
   * Never accidentally wipes an existing selection when dragging over empty ground.
   */
  public selectBoxScreen(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    isShift: boolean
  ): number {
    const project = this.makeScreenProjector();
    const hits = getUnitsInScreenBox(
      this.ants,
      startX,
      startY,
      endX,
      endY,
      this.cameraZoom,
      project,
      (ant) => this.isPlayerOwnedAnt(ant)
    );

    if (hits.length === 0) {
      return 0;
    }

    this.selectedBuilding = null;
    if (!isShift) {
      this.ants.forEach((a) => (a.selected = false));
    }
    for (const ant of hits) {
      ant.selected = true;
    }
    sound.playSelect();
    return hits.length;
  }

  /**
   * Returns ant entity under given world coordinates (with optional padding)
   */
  public getAntAtWorld(worldX: number, worldY: number, padding: number = 18): AntEntity | null {
    let closestAnt: AntEntity | null = null;
    let closestDist = Infinity;
    for (const ant of this.ants) {
      if (ant.hp <= 0 || !this.isPlayerOwnedAnt(ant)) continue;
      const dx = ant.x - worldX;
      const dy = ant.y - worldY;
      const d = Math.hypot(dx, dy);
      if (d <= ant.radius + padding && d < closestDist) {
        closestDist = d;
        closestAnt = ant;
      }
    }
    return closestAnt;
  }

  /**
   * Selects all units of the same caste in the player's colony (e.g. on double-click)
   */
  public selectAllOfCaste(caste: AntCaste, addToSelection: boolean = false): number {
    let count = 0;
    this.selectedBuilding = null;

    this.ants.forEach((ant) => {
      if (ant.caste === caste && this.isPlayerOwnedAnt(ant) && ant.hp > 0) {
        ant.selected = true;
        count++;
      } else if (!addToSelection) {
        ant.selected = false;
      }
    });
    if (count > 0) sound.playSelect();
    this.syncUIState();
    return count;
  }

  /**
   * Finds the closest walkable approach point around a wall tile, checking all 8 surrounding
   * neighbors (both cardinal AND diagonal corners) so units can approach & break walls from any angle.
   */
  private getClosestWallApproachPoint(ant: AntEntity, tile: MapTile): { x: number; y: number } {
    const tileCenterX = tile.x + TILE_SIZE / 2;
    const tileCenterY = tile.y + TILE_SIZE / 2;
    let bestPoint: { x: number; y: number } | null = null;
    let bestDistSq = Infinity;

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const neighbor = this.getTile(tile.col + dc, tile.row + dr);
        if (!neighbor || neighbor.blocked) continue;

        // Point inside neighbor tile nudged slightly toward the wall edge/corner
        const ncx = neighbor.x + TILE_SIZE / 2;
        const ncy = neighbor.y + TILE_SIZE / 2;
        const toWallX = tileCenterX - ncx;
        const toWallY = tileCenterY - ncy;
        const len = Math.hypot(toWallX, toWallY) || 1;
        const nudge = Math.max(0, TILE_SIZE * 0.25);
        const candX = ncx + (toWallX / len) * nudge;
        const candY = ncy + (toWallY / len) * nudge;
        const pt = isCircleWalkable(candX, candY, ant.radius, this.mapTiles, 2)
          ? { x: candX, y: candY }
          : { x: ncx, y: ncy };

        const dSq = (pt.x - ant.x) * (pt.x - ant.x) + (pt.y - ant.y) * (pt.y - ant.y);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestPoint = pt;
        }
      }
    }

    if (bestPoint) return bestPoint;
    return getWalkableTarget(tileCenterX, tileCenterY, ant.radius, this.mapTiles);
  }

  /**
   * Explicit Break Wall command (activated via Break Wall mode + clicking a wall tile).
   * Works for selected Queen, Soldiers, and Workers, including diagonal wall approach & contact.
   */
  public issueBreakWallOrder(worldX: number, worldY: number, isShift?: boolean): boolean {
    const targetTile = this.getTileAtWorld(worldX, worldY);
    if (!targetTile || !targetTile.blocked || targetTile.maxHp >= 9999) {
      sound.playAlert();
      return false;
    }

    const selectedBreakers = this.ants.filter(
      (a) => a.selected && a.hp > 0 && canCasteBreakWall(a.caste)
    );
    if (selectedBreakers.length === 0) {
      sound.playAlert();
      return false;
    }

    const shiftHeld = Boolean(
      isShift ?? (this.isShiftActive || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))
    );

    const tileKey = `${targetTile.col},${targetTile.row}`;
    const tileCenter = { x: targetTile.x + TILE_SIZE / 2, y: targetTile.y + TILE_SIZE / 2 };

    sound.playCommand();
    this.beacons.push({ x: tileCenter.x, y: tileCenter.y, type: 'rally', life: 1.0 });

    if (!shiftHeld) {
      for (const ant of selectedBreakers) {
        ant.orderQueue = [];
        if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
          this.cancelQueenPendingBuilds(ant);
        }
      }
    }

    for (const ant of selectedBreakers) {
      ant.hasManualOrder = true;
      ant.patrolTimer = 0;

      // Instant Queen smash if Mining Mode is ON, energy >= 20, NOT shift-queueing, and already touching wall (cardinal or diagonal)
      if (
        !shiftHeld &&
        ant.caste === 'queen' &&
        this.queenMiningMode &&
        (ant.energy || 0) >= 20 &&
        isWithinWallBreakReach(ant.x, ant.y, ant.radius, targetTile.x, targetTile.y, TILE_SIZE)
      ) {
        this.breakWallBlockInstantly(ant, targetTile);
        return true;
      }

      const order: AntOrder = {
        type: 'dig',
        targetTileKey: tileKey,
        targetPos: tileCenter,
        description: `Briser mur (${targetTile.col}, ${targetTile.row})`,
      };

      const isBusy =
        ant.state !== 'idle' ||
        ant.targetPos !== null ||
        ant.targetTileKey !== null ||
        ant.targetEntityId !== null ||
        (ant.orderQueue && ant.orderQueue.length > 0);

      if (shiftHeld && isBusy) {
        ant.orderQueue = ant.orderQueue || [];
        ant.orderQueue.push(order);
      } else {
        this.executeAntOrder(ant, order);
      }
    }

    return true;
  }

  /**
   * Queen Instant Break wall trigger (legacy helper kept for direct calls; UI & hotkey now use Break Wall mode)
   */
  public queenInstantBreakTarget() {
    this.setCommandCursor('break_wall');
  }

  /**
   * Instantly breaks a wall block in one shot using 20 Queen energy
   */
  public breakWallBlockInstantly(queen: AntEntity, tile: MapTile) {
    if ((queen.energy || 0) < 20 || tile.maxHp >= 9999) return;

    queen.energy = (queen.energy || 20) - 20;
    queen.angle = Math.atan2(tile.y + TILE_SIZE / 2 - queen.y, tile.x + TILE_SIZE / 2 - queen.x);
    queen.lastAttackTime = performance.now() / 1000;

    tile.blocked = false;
    tile.hasMucus = true; // Burrow gets lined with mucus!
    tile.type = 'cleared';
    tile.hp = 0;
    this.fogManager?.invalidateExplorationCache();
    this.fogDirty = true;

    this.stats.dirtExcavated++;
    this.stats.score += 25;
    this.cameraShake = 5;

    sound.playDig();
    this.spawnParticleBurst(tile.x + TILE_SIZE / 2, tile.y + TILE_SIZE / 2, '#c084fc', 20);
  }

  /**
   * Executes a specific AntOrder immediately
   */
  public executeAntOrder(ant: AntEntity, order: AntOrder) {
    ant.hasManualOrder = true;
    ant.patrolTimer = 0;
    ant.patrolOrigin = null;
    ant.patrolTarget = null;
    ant.patrolWaypoints = null;
    ant.patrolWaypointIndex = 0;
    if (order.type !== 'build') {
      ant.activeBuildId = null;
    }

    switch (order.type) {
      case 'build': {
        if (ant.caste === 'queen' && order.pendingBuildId) {
          const pending = this.pendingBuilds.find((pb) => pb.id === order.pendingBuildId);
          if (!pending) {
            this.advanceAntOrder(ant);
            return;
          }
          ant.activeBuildId = pending.id;
          ant.commandMode = 'build';
          ant.targetPos = getWalkableTarget(pending.worldX, pending.worldY, ant.radius, this.mapTiles);
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'dig': {
        if (order.targetTileKey && canCasteBreakWall(ant.caste)) {
          const [tc, tr] = order.targetTileKey.split(',').map(Number);
          const tile = this.getTile(tc, tr);
          if (!tile || !tile.blocked || tile.maxHp >= 9999) {
            this.advanceAntOrder(ant);
            return;
          }

          if (
            ant.caste === 'queen' &&
            this.queenMiningMode &&
            (ant.energy || 0) >= 20 &&
            isWithinWallBreakReach(ant.x, ant.y, ant.radius, tile.x, tile.y, TILE_SIZE)
          ) {
            this.breakWallBlockInstantly(ant, tile);
            this.advanceAntOrder(ant);
            return;
          }

          ant.commandMode = 'move';
          ant.targetTileKey = order.targetTileKey;
          ant.targetPos = this.getClosestWallApproachPoint(ant, tile);
          ant.targetEntityId = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = isWithinWallBreakReach(ant.x, ant.y, ant.radius, tile.x, tile.y, TILE_SIZE)
            ? 'digging'
            : 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'attack': {
        if (order.targetEntityId) {
          const enemy = this.enemies.find((e) => e.id === order.targetEntityId);
          const rival = (this.gameMode === 'pvp' || this.gameMode === 'ctf')
            ? this.ants.find((a) => a.id === order.targetEntityId && a.team !== ant.team && a.hp > 0)
            : null;
          if (!enemy && !rival) {
            this.advanceAntOrder(ant);
            return;
          }
          ant.commandMode = 'attack_target';
          ant.targetEntityId = order.targetEntityId;
          ant.targetPos = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'attacking';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'attack_move': {
        if (order.targetPos) {
          ant.commandMode = 'attack_move';
          ant.targetPos = getWalkableTarget(order.targetPos.x, order.targetPos.y, ant.radius, this.mapTiles);
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'patrol': {
        if (order.patrolWaypoints && order.patrolWaypoints.length >= 2) {
          const waypoints = order.patrolWaypoints.map((pt) =>
            getWalkableTarget(pt.x, pt.y, ant.radius, this.mapTiles)
          );
          ant.commandMode = 'patrol';
          ant.patrolWaypoints = waypoints;
          ant.patrolWaypointIndex = 0;
          ant.patrolOrigin = { ...waypoints[0] };
          ant.patrolTarget = { ...waypoints[0] };
          ant.targetPos = { ...waypoints[0] };
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else if (order.targetPos) {
          const dest = getWalkableTarget(order.targetPos.x, order.targetPos.y, ant.radius, this.mapTiles);
          ant.commandMode = 'patrol';
          ant.patrolWaypoints = null;
          ant.patrolWaypointIndex = 0;
          ant.patrolOrigin = order.patrolOrigin ? { ...order.patrolOrigin } : { x: ant.x, y: ant.y };
          ant.patrolTarget = dest;
          ant.targetPos = dest;
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'gather': {
        if (order.targetEntityId) {
          const res = this.resources.find((r) => r.id === order.targetEntityId);
          if (!res || res.amount <= 0) {
            this.advanceAntOrder(ant);
            return;
          }
          ant.commandMode = 'move';
          if (ant.caste === 'worker') {
            ant.targetEntityId = res.id;
            ant.targetPos = getWalkableTarget(res.x, res.y, ant.radius, this.mapTiles);
            ant.targetTileKey = null;
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            ant.pathTimer = 0;
            ant.state = 'moving';
          } else {
            ant.targetPos = getWalkableTarget(res.x, res.y, ant.radius, this.mapTiles);
            ant.targetEntityId = null;
            ant.targetTileKey = null;
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            ant.pathTimer = 0;
            ant.state = 'moving';
          }
        } else if (order.targetPos) {
          ant.commandMode = 'move';
          ant.targetPos = getWalkableTarget(order.targetPos.x, order.targetPos.y, ant.radius, this.mapTiles);
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }

      case 'move':
      default: {
        if (order.targetPos) {
          // STRICT MOVE / DISENGAGE: clears targetEntityId and prevents combat re-lock while moving
          ant.commandMode = 'move';
          ant.targetPos = getWalkableTarget(order.targetPos.x, order.targetPos.y, ant.radius, this.mapTiles);
          ant.targetEntityId = null;
          ant.targetTileKey = null;
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          ant.pathTimer = 0;
          ant.state = 'moving';
        } else {
          this.advanceAntOrder(ant);
        }
        break;
      }
    }
  }

  /**
   * Advances an ant to its next queued order or marks it idle
   */
  public advanceAntOrder(ant: AntEntity): boolean {
    if (ant.orderQueue && ant.orderQueue.length > 0) {
      const nextOrder = ant.orderQueue.shift()!;
      this.executeAntOrder(ant, nextOrder);
      return true;
    }

    // Check if the ant is back near base or near a worker to reset manual order flag
    const isNearBase = this.isNearColonyBase(ant.x, ant.y, ant.team, 130);
    const isNearWorker = this.ants.some(
      (w) => w.caste === 'worker' && w.hp > 0 && (!ant.team || w.team === ant.team) && Math.hypot(w.x - ant.x, w.y - ant.y) <= 130
    );
    if (isNearBase || isNearWorker) {
      ant.hasManualOrder = false;
    }

    ant.state = 'idle';
    ant.commandMode = 'auto';
    ant.targetPos = null;
    ant.targetEntityId = null;
    ant.targetTileKey = null;
    ant.activeBuildId = null;
    ant.patrolOrigin = null;
    ant.patrolTarget = null;
    ant.patrolWaypoints = null;
    ant.patrolWaypointIndex = 0;
    ant.pathWaypoints = undefined;
    ant.pathIndex = 0;
    return false;
  }

  /**
   * Main command dispatcher (handles direct commands and Shift order queueing)
   */
  public handleRightClick(worldX: number, worldY: number, isShift?: boolean) {
    const selectedAnts = this.ants.filter((a) => a.selected);
    if (selectedAnts.length === 0) {
      // StarCraft-style right-click patrol rally point when a unit production building is selected
      if (
        this.selectedBuilding &&
        this.selectedBuilding.hp > 0 &&
        isUnitProductionBuilding(this.selectedBuilding.type)
      ) {
        this.setBuildingRallyPoint(this.selectedBuilding.id, worldX, worldY);
      }
      return;
    }

    sound.playCommand();

    const shiftHeld = Boolean(
      isShift ?? (this.isShiftActive || this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'))
    );

    // If shift is not held, clear existing order queues and cancel Queen pending builds
    if (!shiftHeld) {
      for (const ant of selectedAnts) {
        ant.orderQueue = [];
        if (ant.caste === 'queen' && (ant.activeBuildId || this.pendingBuilds.length > 0)) {
          this.cancelQueenPendingBuilds(ant);
        }
      }
    }

    for (const ant of selectedAnts) {
      ant.hasManualOrder = true;
      ant.patrolTimer = 0;
    }

    // Note: Direct right-clicking a wall does NOT break walls; players must activate Break Wall mode [E] first.
    // Right-clicking near or on a wall simply moves selected units to the closest walkable ground tile below.

    // 2. Right click on Enemy
    let clickedEnemy: EnemyEntity | null = null;
    for (const enemy of this.enemies) {
      const dx = enemy.x - worldX;
      const dy = enemy.y - worldY;
      if (dx * dx + dy * dy <= (enemy.radius + 15) * (enemy.radius + 15)) {
        clickedEnemy = enemy;
        break;
      }
    }

    if (clickedEnemy) {
      this.beacons.push({ x: clickedEnemy.x, y: clickedEnemy.y, type: 'attack', life: 1.0 });
      for (const ant of selectedAnts) {
        const order: AntOrder = {
          type: 'attack',
          targetEntityId: clickedEnemy.id,
          targetPos: { x: clickedEnemy.x, y: clickedEnemy.y },
          description: `Attaquer ${clickedEnemy.name}`,
        };

        const isBusy = ant.state !== 'idle' || ant.targetPos !== null || ant.targetTileKey !== null || ant.targetEntityId !== null || (ant.orderQueue && ant.orderQueue.length > 0);

        if (shiftHeld && isBusy) {
          ant.orderQueue = ant.orderQueue || [];
          ant.orderQueue.push(order);
        } else {
          this.executeAntOrder(ant, order);
        }
      }
      return;
    }

    // 3. Right click on Resource Node (Gather)
    let clickedResource: ResourceNode | null = null;
    for (const res of this.resources) {
      const dx = res.x - worldX;
      const dy = res.y - worldY;
      if (dx * dx + dy * dy <= (res.radius + 15) * (res.radius + 15) && res.amount > 0) {
        clickedResource = res;
        break;
      }
    }

    if (clickedResource) {
      this.beacons.push({ x: clickedResource.x, y: clickedResource.y, type: 'gather', life: 1.0 });
      for (const ant of selectedAnts) {
        let order: AntOrder;
        if (ant.caste === 'worker') {
          order = {
            type: 'gather',
            targetEntityId: clickedResource.id,
            targetPos: { x: clickedResource.x, y: clickedResource.y },
            description: 'Récolter ressource',
          };
        } else {
          const guardAngle = Math.random() * Math.PI * 2;
          const guardDist = clickedResource.radius + 20 + Math.random() * 20;
          const candX = clickedResource.x + Math.cos(guardAngle) * guardDist;
          const candY = clickedResource.y + Math.sin(guardAngle) * guardDist;
          order = {
            type: 'move',
            targetPos: getWalkableTarget(candX, candY, ant.radius, this.mapTiles),
            description: 'Garder ressource',
          };
        }

        const isBusy = ant.state !== 'idle' || ant.targetPos !== null || ant.targetTileKey !== null || ant.targetEntityId !== null || (ant.orderQueue && ant.orderQueue.length > 0);

        if (shiftHeld && isBusy) {
          ant.orderQueue = ant.orderQueue || [];
          ant.orderQueue.push(order);
        } else {
          this.executeAntOrder(ant, order);
        }
      }
      return;
    }

    // 4. Move / Disengage to Location (StarCraft Formation & Strict Disengage)
    this.beacons.push({ x: worldX, y: worldY, type: 'gather', life: 0.9 });
    const count = selectedAnts.length;
    selectedAnts.forEach((ant, idx) => {
      const destPos = this.computeFormationDestination(worldX, worldY, idx, count, ant.radius);

      const order: AntOrder = {
        type: 'move',
        targetPos: destPos,
        description: 'Déplacement / Dégager',
      };

      const isBusy = ant.state !== 'idle' || ant.targetPos !== null || ant.targetTileKey !== null || ant.targetEntityId !== null || (ant.orderQueue && ant.orderQueue.length > 0);

      if (shiftHeld && isBusy) {
        ant.orderQueue = ant.orderQueue || [];
        ant.orderQueue.push(order);
      } else {
        this.executeAntOrder(ant, order);
      }
    });
  }

  public spawnParticleBurst(x: number, y: number, color: string, count: number = 8) {
    const density = this.settings?.particleDensity ?? 'high';
    const scale = density === 'low' ? 0.35 : density === 'medium' ? 0.65 : 1.0;
    const effectiveCount = count > 0 ? Math.max(1, Math.round(count * scale)) : 0;
    for (let i = 0; i < effectiveCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.3 + Math.random() * 0.4,
        maxLife: 0.7,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  // Game Loop
  public start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.isPaused = false;
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public stop() {
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.threeRenderer?.cancelPendingSync();
  }

  public dispose() {
    this.stop();
    if (this.unbindPeerListeners) {
      this.unbindPeerListeners();
      this.unbindPeerListeners = null;
    }
    if (this.threeRenderer) {
      this.threeRenderer.dispose();
      this.threeRenderer = null;
      this.is3DEnabled = false;
    }
  }

  public setPaused(paused: boolean) {
    this.isPaused = paused;
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  private loop = (time: number) => {
    if (!this.isRunning) return;

    const rawDt = (time - this.lastTime) / 1000;
    this.lastTime = time;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.lastFrameDt = dt;

    if (!this.isPaused) {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.updateSimulation(dt);
      }
    }

    this.render();
    if (!this.isRunning) return;

    if (this.threeRenderer?.isSoftwareGl) {
      this.threeRenderer.afterDraw(() => {
        if (this.isRunning) this.loop(performance.now());
      });
    } else {
      this.animationFrameId = requestAnimationFrame(this.loop);
    }
  };

  private updateSimulation(dt: number) {
    this.stats.elapsedTime += dt;

    // Camera Panning (ZQSD / WASD, Arrow Keys & Edge Panning)
    const panMultiplier = this.settings?.cameraPanSpeed ?? 1.0;
    const panSpeed = 760 * panMultiplier * dt / this.cameraZoom;
    if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) this.cameraX -= panSpeed;
    if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) this.cameraX += panSpeed;
    if (this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW')) this.cameraY -= panSpeed;
    if (this.keysHeld.has('ArrowDown') || this.keysHeld.has('KeyS')) this.cameraY += panSpeed;

    // Desktop Edge Panning when mouse is close to viewport edges
    if ((this.settings?.edgePanning ?? true) && !this.touchStartPos && this.mouseX > 0 && this.mouseY > 0 && this.mouseX < this.viewWidth && this.mouseY < this.viewHeight) {
      const edge = 18;
      if (this.mouseX < edge) this.cameraX -= panSpeed * 0.9;
      else if (this.mouseX > this.viewWidth - edge) this.cameraX += panSpeed * 0.9;
      if (this.mouseY < edge) this.cameraY -= panSpeed * 0.9;
      else if (this.mouseY > this.viewHeight - edge) this.cameraY += panSpeed * 0.9;
    }
    this.clampCamera();

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 15);
    }

    // Queen Energy Regeneration: 1 every 3s base + upgrades for player Queen
    const queen = this.ants.find((a) => a.caste === 'queen' && a.team === this.playerTeam) || this.ants.find((a) => a.caste === 'queen');
    if (queen) {
      const regenRate = calculateQueenEnergyRegen(this.upgrades);
      queen.energy = Math.min(QUEEN_MAX_ENERGY, (queen.energy || 0) + regenRate * dt);
    }

    // P2P Multiplayer Sync (10 Hz lightweight state heartbeat)
    if (this.roomId) {
      this.peerSyncTimer += dt;
      if (this.peerSyncTimer >= 0.1) {
        this.peerSyncTimer = 0;
        if (queen) {
          multiplayer.sendPeerSync({
            team: this.playerTeam,
            queenPos: { x: Math.round(queen.x), y: Math.round(queen.y) },
            queenHp: Math.round(queen.hp),
            queenType: this.queenType,
          });
        }
      }
    }

    // Infinite 5s Central Resource Spawner (max 20 points, 200 food each)
    this.resourceSpawnTimer += dt;
    if (this.resourceSpawnTimer >= 5.0) {
      this.resourceSpawnTimer = 0;
      this.spawnRandomCentralResource();
    }

    // Larvae Spawning
    const incubationRate = 4.0;
    this.larvaSpawnTimer += dt;
    if (this.larvaSpawnTimer >= incubationRate) {
      this.larvaSpawnTimer = 0;
      if (this.colonyResources.larvae < this.colonyResources.maxLarvae) {
        this.colonyResources.larvae++;
      }
    }

    // Game Mode Updates
    if (this.gameMode === 'waves') {
      this.updateWaveLogic(dt);
    } else if (this.gameMode === 'ctf') {
      this.updateCTFLogic(dt);
    } else if (this.gameMode === 'pvp') {
      // PvP Victory Check: if rival queen is dead -> Victory!
      const anyRivalAlive = this.ants.some(
        (a) => a.caste === 'queen' && a.team !== this.playerTeam && a.hp > 0
      );
      if (!anyRivalAlive) {
        this.stop();
        sound.playVictory();
        this.callbacks.onVictory(this.generateFinalStats(true));
        return;
      }
    }

    // Classic RTS Fog of War update at ~20 Hz (plus instant refresh on wall break / build / fog toggle)
    if (this.fogManager) {
      this.fogUpdateTimer += dt;
      if (this.fogDirty || this.fogUpdateTimer >= 0.05) {
        this.fogUpdateTimer = 0;
        this.fogDirty = false;
        this.fogManager.update(
          this.getPlayerVisionSources(),
          (ox, oy, r, rays) => this.getVisionPolygon(ox, oy, r, rays)
        );
      }
    }

    if (this.gameMode !== 'waves') {
      this.pvpStorageUpkeepTimer += dt;
      if (this.pvpStorageUpkeepTimer >= 45) {
        this.pvpStorageUpkeepTimer -= 45;
        this.processStorageDepotWaveUpkeep();
      }
    }

    this.updateQueenResearch(dt);
    this.updateBuildings(dt);
    this.updateAnts(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);

    // Beacons decay
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      this.beacons[i].life -= dt * 1.5;
      if (this.beacons[i].life <= 0) {
        this.beacons.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    if (!queen || queen.hp <= 0) {
      this.stop();
      sound.playDefeat();
      this.callbacks.onGameOver(this.generateFinalStats(false));
      return;
    }

    // Time-based React HUD sync (~8.3 Hz regardless of 60Hz/144Hz/240Hz Windows monitors)
    this.uiSyncTimer += dt;
    if (this.uiSyncTimer >= 0.12) {
      this.uiSyncTimer = 0;
      this.updateColonyPopulation();
      this.callbacks.onStateUpdate({
        resources: { ...this.colonyResources },
        wave: {
          ...this.wave,
          enemyCount: this.enemies.length,
          isEndlessMode: this.isEndlessMode,
        },
        selectedAnts: this.ants.filter((a) => a.selected),
        selectedBuilding: this.selectedBuilding
          ? {
              ...this.selectedBuilding,
              linkedBuildingIds: this.selectedBuilding.linkedBuildingIds
                ? [...this.selectedBuilding.linkedBuildingIds]
                : undefined,
              rallyPoint: this.selectedBuilding.rallyPoint
                ? { ...this.selectedBuilding.rallyPoint }
                : null,
              patrolRallyPoints: this.selectedBuilding.patrolRallyPoints
                ? this.selectedBuilding.patrolRallyPoints.map((pt) => ({ ...pt }))
                : [],
              researchQueue: this.selectedBuilding.researchQueue
                ? this.selectedBuilding.researchQueue.map((r) => ({ ...r }))
                : [],
            }
          : null,
        buildings: [...this.buildings],
        upgrades: { ...this.upgrades },
        stats: { ...this.stats },
        queenHp: queen.hp,
        maxQueenHp: queen.maxHp,
        queenEnergy: Math.round(queen.energy || 0),
        maxQueenEnergy: QUEEN_MAX_ENERGY,
        stealthHarvesterCount: this.stealthHarvesterCount,
        passiveHarvesterCount: this.passiveHarvesterCount,
        touchMode: this.touchMode,
        buildMode: this.buildMode,
        gameMode: this.gameMode,
        playerTeam: this.playerTeam,
        ctfScores: { ...this.ctfState.scores },
        flagCarrierTeam: this.ctfState.flagCarrierTeam,
        pvpQueens: this.pvpQueens.map((q) => {
          const found = this.ants.find((a) => a.id === q.id);
          return {
            ...q,
            hp: found ? found.hp : 0,
            isAlive: found ? found.hp > 0 : false,
          };
        }),
        queenType: this.queenType,
        queenMiningMode: this.queenMiningMode,
        commandCursor: this.commandCursor,
        pendingBuildsCount: this.pendingBuilds.length,
        controlGroups: this.getControlGroupCounts(),
        queenResearchQueue: this.queenResearchQueue.map((r) => ({ ...r })),
        supportLinkSourceId: this.supportLinkSourceId,
        rallyPointSourceId: this.rallyPointSourceId,
        rallyPlacementMode: this.rallyPlacementMode,
        patrolDraftCount: this.patrolDraftPoints.length,
        storageDepotCount: this.getPlayerStorageDepotCount(true),
        harvesterCount: this.getPlayerHarvesterCount(true),
        harvesterBuiltCount: this.getPlayerHarvesterCount(false),
      });
    }
  }

  private updateCTFLogic(dt: number) {
    if (!this.ctfState.flagCarrierId) {
      // Flag on the ground: check if any ant touches it (within 35px)
      const flagX = this.ctfState.flagPos.x;
      const flagY = this.ctfState.flagPos.y;

      for (const ant of this.ants) {
        if (ant.hp <= 0) continue;
        // User strictly requested: "c'est les unités de combat pas la reine qui peut récupérer des drapeaux"
        const isCombatUnit = ant.caste === 'soldier' || ant.caste === 'spitter' || ant.caste === 'titan' || ant.caste === 'temp_guard';
        if (!isCombatUnit) continue;

        const dx = ant.x - flagX;
        const dy = ant.y - flagY;
        if (dx * dx + dy * dy < 35 * 35) {
          this.ctfState.flagCarrierId = ant.id;
          this.ctfState.flagCarrierTeam = ant.team || this.playerTeam;
          ant.hasFlag = true;
          this.spawnParticleBurst(ant.x, ant.y, '#f59e0b', 12);
          sound.playAlert();
          if (this.roomId) {
            multiplayer.sendCTFEvent({
              action: 'pickup',
              antId: ant.id,
              team: this.ctfState.flagCarrierTeam,
              pos: { x: ant.x, y: ant.y },
            });
          }
          break;
        }
      }
    } else {
      // Flag is carried: find carrier
      const carrier = this.ants.find((a) => a.id === this.ctfState.flagCarrierId);
      if (!carrier || carrier.hp <= 0) {
        // Carrier was killed or despawned: drop flag at last position
        this.ctfState.flagPos = {
          x: carrier ? carrier.x : this.ctfState.flagPos.x,
          y: carrier ? carrier.y : this.ctfState.flagPos.y,
        };
        this.ctfState.flagCarrierId = null;
        this.ctfState.flagCarrierTeam = null;
        if (carrier) carrier.hasFlag = false;
        sound.playCommand();
      } else {
        carrier.hasFlag = true;
        this.ctfState.flagPos.x = carrier.x;
        this.ctfState.flagPos.y = carrier.y;

        // Carrier score check: "les unités de combat doit ramener le drapeau a la reine"
        const carrierTeam = this.ctfState.flagCarrierTeam || carrier.team || this.playerTeam;
        const teamQueen = this.ants.find((a) => a.caste === 'queen' && a.team === carrierTeam && a.hp > 0);

        if (teamQueen) {
          const hdx = carrier.x - teamQueen.x;
          const hdy = carrier.y - teamQueen.y;

          if (hdx * hdx + hdy * hdy < 80 * 80) {
            // SCORE! Delivered to Queen!
            this.ctfState.scores[carrierTeam] = (this.ctfState.scores[carrierTeam] || 0) + 1;
            carrier.hasFlag = false;
            this.ctfState.flagCarrierId = null;
            this.ctfState.flagCarrierTeam = null;
            this.ctfState.flagPos = { x: this.worldWidth / 2, y: this.worldHeight / 2 };
            this.cameraShake = 6;
            this.spawnParticleBurst(teamQueen.x, teamQueen.y, '#f59e0b', 30);
            sound.playVictory();

          if (this.roomId) {
            multiplayer.sendCTFEvent({
              action: 'score',
              team: carrierTeam,
              pos: { x: this.worldWidth / 2, y: this.worldHeight / 2 },
            });
          }

          // Check win condition
          if (this.ctfState.scores[carrierTeam] >= this.ctfState.scoreLimit) {
            this.stop();
            if (carrierTeam === this.playerTeam) {
              this.callbacks.onVictory(this.generateFinalStats(true));
            } else {
              this.callbacks.onGameOver(this.generateFinalStats(false));
            }
          }
        }
      }
    }
  }
}

  private setupMultiplayerSync() {
    if (!this.roomId) return;

    const unbindAction = multiplayer.on('peer_action', (data: any) => {
      if (data.action === 'queen_move') {
        const remoteQueen = this.ants.find((a) => a.caste === 'queen' && a.team === data.team);
        if (remoteQueen) {
          remoteQueen.targetPos = data.targetPos;
          remoteQueen.state = 'moving';
        }
      }
    });

    const unbindSync = multiplayer.on('peer_sync', (data: any) => {
      if (data.senderId === multiplayer.myPlayerId) return;
      const remoteQueen = this.ants.find((a) => a.caste === 'queen' && a.team === data.team);
      if (remoteQueen && data.queenPos) {
        // Smooth interpolation to avoid jerky teleports across P2P latency
        const dist = Math.hypot(data.queenPos.x - remoteQueen.x, data.queenPos.y - remoteQueen.y);
        if (dist > 180) {
          remoteQueen.x = data.queenPos.x;
          remoteQueen.y = data.queenPos.y;
        } else {
          remoteQueen.x += (data.queenPos.x - remoteQueen.x) * 0.45;
          remoteQueen.y += (data.queenPos.y - remoteQueen.y) * 0.45;
        }
        if (data.queenHp !== undefined) remoteQueen.hp = data.queenHp;
        if (data.queenType === 'fire' || data.queenType === 'standard') {
          remoteQueen.queenType = data.queenType;
        }
      }
    });

    const unbindCTF = multiplayer.on('ctf_event', (data: any) => {
      if (data.action === 'score') {
        const teamKey = data.team as 'red' | 'blue' | 'green' | 'purple';
        if (teamKey && this.ctfState.scores[teamKey] !== undefined) {
          this.ctfState.scores[teamKey] = (this.ctfState.scores[teamKey] || 0) + 1;
        }
        this.ctfState.flagPos = { x: this.worldWidth / 2, y: this.worldHeight / 2 };
        this.ctfState.flagCarrierId = null;
        this.ctfState.flagCarrierTeam = null;
        sound.playVictory();
      } else if (data.action === 'pickup') {
        this.ctfState.flagCarrierId = data.antId;
        this.ctfState.flagCarrierTeam = data.team;
      }
    });

    const unbindReconnect = multiplayer.on('peer_reconnected', (info: { playerId?: string }) => {
      if (!multiplayer.isHostRole) return;
      const queens = this.ants
        .filter((a) => a.caste === 'queen')
        .map((q) => ({
          team: q.team,
          x: Math.round(q.x),
          y: Math.round(q.y),
          hp: Math.round(q.hp),
          maxHp: Math.round(q.maxHp),
          queenType: q.queenType,
        }));
      multiplayer.sendStateSnapshot(
        {
          waveNumber: this.wave.waveNumber,
          timeRemaining: this.wave.timeRemaining,
          queens,
          ctfState: this.gameMode === 'ctf' ? this.ctfState : undefined,
        },
        info?.playerId
      );
    });

    const unbindSnapshot = multiplayer.on('state_snapshot', (snap: any) => {
      if (!snap || multiplayer.isHostRole) return;
      if (Array.isArray(snap.queens)) {
        for (const qSnap of snap.queens) {
          if (qSnap.team === this.playerTeam) continue;
          const remoteQueen = this.ants.find((a) => a.caste === 'queen' && a.team === qSnap.team);
          if (remoteQueen) {
            remoteQueen.x = qSnap.x;
            remoteQueen.y = qSnap.y;
            remoteQueen.hp = qSnap.hp;
            if (qSnap.queenType === 'fire' || qSnap.queenType === 'standard') {
              remoteQueen.queenType = qSnap.queenType;
            }
          }
        }
      }
      if (typeof snap.waveNumber === 'number' && snap.waveNumber > this.wave.waveNumber) {
        this.wave.waveNumber = snap.waveNumber;
      }
      if (snap.ctfState && this.gameMode === 'ctf') {
        this.ctfState = { ...this.ctfState, ...snap.ctfState };
      }
    });

    this.unbindPeerListeners = () => {
      unbindAction();
      unbindSync();
      unbindCTF();
      unbindReconnect();
      unbindSnapshot();
    };
  }

  public enableEndlessMode() {
    this.isEndlessMode = true;
    this.wave.isEndlessMode = true;
    this.wave.totalWaves = 999;
  }

  private updateBuildings(dt: number) {
    for (const b of this.buildings) {
      if (b.isConstructing) {
        const dur = Math.max(0.01, b.constructionDuration || HARVESTER_CONSTRUCTION_DURATION);
        b.constructionProgress = Math.min(1, (b.constructionProgress ?? 0) + dt / dur);
        b.spawnTimer += dt;
        if (b.spawnTimer >= 0.45) {
          b.spawnTimer = 0;
          this.spawnParticleBurst(b.worldX, b.worldY, '#fbbf24', 3);
        }
        if (b.constructionProgress >= 1) {
          b.isConstructing = false;
          b.constructionProgress = 1;
          b.spawnTimer = 0;
          sound.playUpgrade();
          this.spawnParticleBurst(b.worldX, b.worldY, '#fbbf24', 18);
          if (b.type === 'harvester' && b.spawnedUnitIds.length === 0) {
            const dedicatedWorker = this.createAnt('worker', b.worldX, b.worldY + 18, {
              assignedBuildingId: b.id,
              isCloaked: false,
              workerRole: 'forager',
            });
            this.ants.push(dedicatedWorker);
            b.spawnedUnitIds.push(dedicatedWorker.id);
            this.spawnParticleBurst(b.worldX, b.worldY + 14, '#34d399', 12);
            this.updateColonyPopulation();
          } else if (b.type === 'support_bastion' && b.spawnedUnitIds.length === 0) {
            const supplier = this.createAnt('worker', b.worldX + 14, b.worldY + 8, {
              assignedBuildingId: b.id,
              workerRole: 'support_supplier',
              team: b.team,
            });
            this.ants.push(supplier);
            b.spawnedUnitIds.push(supplier.id);
            this.spawnParticleBurst(b.worldX, b.worldY + 10, '#fbbf24', 14);
            this.updateColonyPopulation();
          } else if (b.type === 'storage_depot' && b.spawnedUnitIds.length === 0) {
            const baseWorkers = calculateStorageDepotMaxWorkers(b);
            for (let w = 0; w < baseWorkers; w++) {
              const angle = (w * Math.PI * 2) / baseWorkers;
              const carrier = this.createAnt(
                'worker',
                b.worldX + Math.cos(angle) * 16,
                b.worldY + Math.sin(angle) * 16,
                {
                  assignedBuildingId: b.id,
                  workerRole: 'storage_carrier',
                  team: b.team,
                }
              );
              this.ants.push(carrier);
              b.spawnedUnitIds.push(carrier.id);
            }
            this.spawnParticleBurst(b.worldX, b.worldY, '#f59e0b', 18);
            this.updateColonyPopulation();
          } else if (b.type === 'soldier_chamber' && b.spawnedUnitIds.length === 0) {
            const soldier = this.createAnt('soldier', b.worldX, b.worldY + 14, {
              assignedBuildingId: b.id,
              team: b.team,
            });
            this.ants.push(soldier);
            b.spawnedUnitIds.push(soldier.id);
            b.lastUnitHatchTime = performance.now() / 1000;
            this.dispatchUnitToBuildingPatrolRally(soldier, b);
            this.spawnParticleBurst(b.worldX, b.worldY + 10, '#f87171', 16);
            this.updateColonyPopulation();
          } else if (b.type === 'spitter_den' && b.spawnedUnitIds.length === 0) {
            const spitter = this.createAnt('spitter', b.worldX, b.worldY + 14, {
              assignedBuildingId: b.id,
              team: b.team,
            });
            this.ants.push(spitter);
            b.spawnedUnitIds.push(spitter.id);
            b.lastUnitHatchTime = performance.now() / 1000;
            this.dispatchUnitToBuildingPatrolRally(spitter, b);
            this.spawnParticleBurst(b.worldX, b.worldY + 10, '#a3e635', 16);
            this.updateColonyPopulation();
          }
          this.syncUIState();
        }
        continue;
      }

      b.spawnTimer += dt;

      // Defense Nest: Maintains 2 guards by default (+1 per personal defenseGuardLevel, up to 5 at lvl 3).
      // Any dead guard is automatically regenerated until the nest reaches its full personal capacity.
      if (b.type === 'defense_nest') {
        b.spawnedUnitIds = b.spawnedUnitIds.filter((id) =>
          this.ants.some((a) => a.id === id && a.hp > 0)
        );
        const maxGuards = calculateDefenseNestMaxGuards(b);

        if (b.spawnedUnitIds.length < maxGuards && b.spawnTimer >= b.spawnInterval) {
          b.spawnTimer = 0;
          // Pick a walkable (non-blocked) tile around 1 block distance so guards NEVER get stuck in walls
          let spawnX = b.worldX;
          let spawnY = b.worldY;
          const baseAngle = Math.random() * Math.PI * 2;
          for (let attempt = 0; attempt < 8; attempt++) {
            const ang = baseAngle + (attempt * Math.PI) / 4;
            const cx = b.worldX + Math.cos(ang) * 42;
            const cy = b.worldY + Math.sin(ang) * 42;
            if (isCircleWalkable(cx, cy, 10, this.mapTiles)) {
              spawnX = cx;
              spawnY = cy;
              break;
            }
          }
          const guard = this.createAnt(
            'temp_guard',
            spawnX,
            spawnY,
            { assignedBuildingId: b.id, isTemporary: true }
          );
          this.ants.push(guard);
          b.spawnedUnitIds.push(guard.id);
          b.lastUnitHatchTime = performance.now() / 1000;
          this.spawnParticleBurst(guard.x, guard.y, '#fbbf24', 10);
        }
      }

      // Harvester Building in Passive Siphon Mode: +2 food every 4s (x2 -> +4, x4 -> +8 with personal upgrade!)
      if (b.type === 'harvester' && b.mode === 'passive_siphon') {
        b.passiveTimer = (b.passiveTimer || 0) + dt;
        if (b.passiveTimer >= 4.0) {
          b.passiveTimer = 0;
          const siphonYield = 2 * getHarvesterProductionMultiplier(b.harvesterProductionLevel || 0);
          if (this.hasActiveStorageDepot(b.team)) {
            const cap = b.localFoodCapacity || getHarvesterLocalFoodCap(b.harvesterProductionLevel || 0);
            b.localFood = Math.min(cap, (b.localFood || 0) + siphonYield);
          } else {
            this.addColonyFood(siphonYield);
          }
          this.spawnParticleBurst(b.worldX, b.worldY, '#22c55e', 4);
        }
      }

      // Storage Depot: auto-restore paused high-tier upkeep if food becomes available + maintain 2..4 carrier workers
      if (b.type === 'storage_depot') {
        if (b.storageUpkeepPaused) {
          const upkeep = calculateStorageDepotWaveUpkeep(b);
          if (upkeep > 0 && this.colonyResources.food >= upkeep) {
            this.colonyResources.food -= upkeep;
            b.storageUpkeepPaused = false;
            this.colonyResources.maxFood = calculateColonyFoodCap(this.buildings, this.playerTeam);
            this.spawnParticleBurst(b.worldX, b.worldY, '#fbbf24', 12);
          }
        }
        b.spawnedUnitIds = b.spawnedUnitIds.filter((id) =>
          this.ants.some((a) => a.id === id && a.hp > 0)
        );
        const maxCarriers = calculateStorageDepotMaxWorkers(b);
        if (b.spawnedUnitIds.length < maxCarriers && b.spawnTimer >= b.spawnInterval) {
          b.spawnTimer = 0;
          const carrier = this.createAnt(
            'worker',
            b.worldX + (Math.random() - 0.5) * 24,
            b.worldY + (Math.random() - 0.5) * 24,
            {
              assignedBuildingId: b.id,
              workerRole: 'storage_carrier',
              team: b.team,
            }
          );
          this.ants.push(carrier);
          b.spawnedUnitIds.push(carrier.id);
          this.spawnParticleBurst(b.worldX, b.worldY, '#f59e0b', 8);
        }
      }

      // Support Bastion: prune dead/out-of-range links + maintain 1 dedicated supplier worker
      if (b.type === 'support_bastion') {
        b.internalFoodCapacity = calculateSupportInternalFoodCap(b);
        if (b.linkedBuildingIds && b.linkedBuildingIds.length > 0) {
          b.linkedBuildingIds = b.linkedBuildingIds.filter((id) => {
            const target = this.buildings.find((tb) => tb.id === id && tb.hp > 0);
            return Boolean(target && areBuildingsAdjacentOneTile(b, target));
          });
        }
        b.spawnedUnitIds = b.spawnedUnitIds.filter((id) =>
          this.ants.some((a) => a.id === id && a.hp > 0)
        );
        if (b.spawnedUnitIds.length < 1 && b.spawnTimer >= b.spawnInterval) {
          b.spawnTimer = 0;
          const supplier = this.createAnt(
            'worker',
            b.worldX + (Math.random() - 0.5) * 20,
            b.worldY + (Math.random() - 0.5) * 20,
            {
              assignedBuildingId: b.id,
              workerRole: 'support_supplier',
              team: b.team,
            }
          );
          this.ants.push(supplier);
          b.spawnedUnitIds.push(supplier.id);
          this.spawnParticleBurst(b.worldX, b.worldY, '#22d3ee', 8);
        }
      }

      // Local per-building research queue (Turret 4 local upgrades OR personal 2-level Regeneration on ANY building)
      if (b.researchQueue && b.researchQueue.length > 0) {
        const activeResearch = b.researchQueue[0];
        activeResearch.remaining -= dt;
        if (activeResearch.remaining <= 0) {
          b.researchQueue.shift();
          if (b.type === 'turret' && activeResearch.upgradeId !== 'buildingRegenLevel') {
            const upId = activeResearch.upgradeId as TurretUpgradeId;
            b[upId] = ((b[upId] as number) || 0) + 1;
            if (upId === 'turretRegenLevel') {
              b.buildingRegenLevel = b.turretRegenLevel;
            }
            const nextStats = calculateTurretStats(b);
            if (upId === 'turretHpLevel') {
              b.maxHp = nextStats.maxHp;
              b.hp = Math.min(b.maxHp, b.hp + 100);
            }
            b.turretRange = nextStats.range;
            b.turretDamage = nextStats.damage;
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#38bdf8', 18);
          } else if (activeResearch.upgradeId === 'buildingRegenLevel') {
            b.buildingRegenLevel = Math.min(
              BUILDING_REGEN_UPGRADE_CONFIG.maxLevel,
              (b.buildingRegenLevel || 0) + 1
            );
            if (b.type === 'turret') {
              b.turretRegenLevel = b.buildingRegenLevel;
            }
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#34d399', 18);
          } else if (activeResearch.upgradeId === 'defenseGuardLevel') {
            b.defenseGuardLevel = Math.min(
              DEFENSE_GUARD_UPGRADE_CONFIG.maxLevel,
              (b.defenseGuardLevel || 0) + 1
            );
            // Prime spawnTimer so the newly unlocked guard spawns promptly
            b.spawnTimer = b.spawnInterval;
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#c084fc', 20);
          } else if (activeResearch.upgradeId === 'storageWorkerLevel') {
            b.storageWorkerLevel = Math.min(
              STORAGE_WORKER_UPGRADE_COSTS.length,
              (b.storageWorkerLevel || 0) + 1
            );
            b.spawnTimer = b.spawnInterval;
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#f59e0b', 20);
          } else if (activeResearch.upgradeId === 'storageTierLevel') {
            b.storageTierLevel = Math.min(STORAGE_MAX_TIER, (b.storageTierLevel || 0) + 1);
            b.storageUpkeepPaused = false;
            this.colonyResources.maxFood = calculateColonyFoodCap(this.buildings, this.playerTeam);
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#fbbf24', 22);
          } else if (activeResearch.upgradeId === 'supportMitigationLevel') {
            b.supportMitigationLevel = Math.min(
              SUPPORT_MAX_MITIGATION_LEVEL,
              (b.supportMitigationLevel || 0) + 1
            );
            b.internalFoodCapacity = calculateSupportInternalFoodCap(b);
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#22d3ee', 22);
          } else if (activeResearch.upgradeId === 'harvesterProductionLevel') {
            b.harvesterProductionLevel = Math.min(
              HARVESTER_PRODUCTION_MAX_LEVEL,
              (b.harvesterProductionLevel || 0) + 1
            );
            b.localFoodCapacity = getHarvesterLocalFoodCap(b.harvesterProductionLevel);
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#10b981', 24);
          } else if (activeResearch.upgradeId === 'supportLinkLevel') {
            b.supportLinkLevel = Math.min(
              SUPPORT_LINK_UPGRADE_COSTS.length,
              (b.supportLinkLevel || 0) + 1
            );
            sound.playUpgrade();
            this.spawnParticleBurst(b.worldX, b.worldY, '#38bdf8', 20);
          }
          this.syncUIState();
        }
      }

      // Personal auto-repair HP regeneration for ANY building that researched Regeneration (Nv 1-2)
      const buildingRegenPerSec = calculateBuildingRegenPerSec(b);
      if (buildingRegenPerSec > 0 && b.hp > 0 && b.hp < b.maxHp) {
        b.regenTimer = (b.regenTimer || 0) + dt;
        if (b.regenTimer >= 1.0) {
          b.regenTimer -= 1.0;
          b.hp = Math.min(b.maxHp, b.hp + buildingRegenPerSec);
        }
      }

      // Tourelle Défensive: stats locales + tir désactivé pendant une recherche
      if (b.type === 'turret') {
        const turretStats = calculateTurretStats(b);
        b.turretRange = turretStats.range;
        b.turretDamage = turretStats.damage;

        // La tourelle NE PEUT PAS TIRER tant qu'elle est en cours d'amélioration !
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);
        if (isUpgrading) {
          b.turretAttackTimer = 0;
        } else {
          // Tir sur l'ennemi le plus proche dans la portée
          b.turretAttackTimer = (b.turretAttackTimer || 0) + dt;
          if (b.turretAttackTimer >= 0.8) {
            let closestEnemy: EnemyEntity | null = null;
            let closestDist = turretStats.range;

            for (const enemy of this.enemies) {
              const dx = enemy.x - b.worldX;
              const dy = enemy.y - b.worldY;
              const d = Math.sqrt(dx * dx + dy * dy);
              if (d < closestDist) {
                closestDist = d;
                closestEnemy = enemy;
              }
            }

            if (closestEnemy) {
              b.turretAttackTimer = 0;
              sound.playAcidSpit();
              const angle = Math.atan2(closestEnemy.y - b.worldY, closestEnemy.x - b.worldX);
              b.turretAimAngle = angle;
              b.lastTurretAttackTime = performance.now() / 1000;
              const spineSpeed = 440;
              const spineLife = Math.max(0.85, (turretStats.range + 80) / spineSpeed);
              const muzzleX = b.worldX + Math.cos(angle) * 20;
              const muzzleY = b.worldY + Math.sin(angle) * 20;
              this.projectiles.push({
                id: `proj_turret_${Date.now()}_${Math.random()}`,
                x: muzzleX,
                y: muzzleY,
                vx: Math.cos(angle) * spineSpeed,
                vy: Math.sin(angle) * spineSpeed,
                speed: spineSpeed,
                damage: turretStats.damage,
                isFriendly: true,
                type: 'spine',
                life: spineLife,
                maxLife: spineLife,
              });
              this.spawnParticleBurst(muzzleX, muzzleY, '#fbbf24', 5);
              this.spawnParticleBurst(muzzleX, muzzleY, '#f59e0b', 3);
            }
          }
        }
      }

      // Épandeur de Mucus: Rayon 3.5 blocs & Entretien 2 Nourriture / 4s
      if (b.type === 'mucus_spreader') {
        b.upkeepTimer = (b.upkeepTimer || 0) + dt;
        if (b.upkeepTimer >= 4.0) {
          b.upkeepTimer = 0;
          if (this.colonyResources.food >= 2) {
            this.colonyResources.food -= 2;
            b.isActive = true;

            // Répand le mucus en cercle de 3.5 blocs
            for (const tile of this.mapTiles) {
              const dist = Math.hypot(tile.col - b.gridX, tile.row - b.gridY);
              if (dist <= 3.5 && !tile.blocked) {
                tile.hasMucus = true;
              }
            }
            this.spawnParticleBurst(b.worldX, b.worldY, '#a855f7', 8);
          } else {
            b.isActive = false;
          }
        }
      }

      // Auto-replenishment for buildings producing permanent units:
      // Harvester (Ouvrier), Soldier Chamber (Soldat), Spitter Den (Cracheur)
      if (
        b.type === 'harvester' ||
        b.type === 'soldier_chamber' ||
        b.type === 'spitter_den'
      ) {
        if (!(b.type === 'harvester' && b.mode === 'passive_siphon')) {
          // Keep only living units
          b.spawnedUnitIds = b.spawnedUnitIds.filter((id) =>
            this.ants.some((a) => a.id === id && a.hp > 0)
          );

          const targetCapacity = b.targetUnitCapacity || 1;

          // If unit count is below target capacity, start respawn countdown
          if (b.spawnedUnitIds.length < targetCapacity) {
            b.unitRespawnTimer = (b.unitRespawnTimer || 0) + dt;
            const respawnCooldown =
              b.type === 'harvester'
                ? 8.0
                : b.type === 'soldier_chamber'
                ? 8.0
                : 10.0;

            if (b.unitRespawnTimer >= respawnCooldown) {
              b.unitRespawnTimer = 0;
              if (this.colonyResources.population < this.colonyResources.maxPopulation) {
                const caste: AntCaste =
                  b.type === 'harvester'
                    ? 'worker'
                    : b.type === 'soldier_chamber'
                    ? 'soldier'
                    : 'spitter';

                const isCloaked = b.type === 'harvester' && b.mode === 'stealth_worker';
                const newUnit = this.createAnt(
                  caste,
                  b.worldX + (Math.random() - 0.5) * 24,
                  b.worldY + (Math.random() - 0.5) * 24,
                  { assignedBuildingId: b.id, isCloaked }
                );
                this.ants.push(newUnit);
                b.spawnedUnitIds.push(newUnit.id);
                b.lastUnitHatchTime = performance.now() / 1000;
                this.dispatchUnitToBuildingPatrolRally(newUnit, b);
                this.updateColonyPopulation();
                sound.playHatch();
                const color =
                  caste === 'worker'
                    ? '#34d399'
                    : caste === 'soldier'
                    ? '#f87171'
                    : '#a3e635';
                this.spawnParticleBurst(b.worldX, b.worldY, color, 14);
              }
            }
          } else {
            b.unitRespawnTimer = 0;
          }
        }
      }

      // Titan Chamber: Produces Titan ONLY when purchased by the player (200 N); pop slot is reserved while incubating
      if (b.type === 'titan_chamber') {
        if (b.isProducingTitan && b.titanProductionTimer !== undefined) {
          b.titanProductionTimer -= dt;
          if (b.titanProductionTimer <= 0) {
            b.isProducingTitan = false;
            b.titanProductionTimer = 0;
            const titan = this.createAnt('titan', b.worldX, b.worldY + 15, {
              assignedBuildingId: b.id,
            });
            this.ants.push(titan);
            b.spawnedUnitIds.push(titan.id);
            b.lastUnitHatchTime = performance.now() / 1000;
            this.dispatchUnitToBuildingPatrolRally(titan, b);
            this.updateColonyPopulation();
            this.stats.antsHatched++;
            sound.playHatch();
            this.spawnParticleBurst(b.worldX, b.worldY, '#818cf8', 25);
            this.syncUIState();
          }
        }
      }
    }
  }

  private updateWaveLogic(dt: number) {
    if (!this.wave.isWaveActive) {
      this.wave.timeRemaining -= dt;
      if (this.wave.timeRemaining <= 10 && !this.wave.incomingWarning) {
        this.wave.incomingWarning = true;
        sound.playAlert();
      }

      if (this.wave.timeRemaining <= 0) {
        this.wave.isWaveActive = true;
        this.wave.incomingWarning = false;
        this.spawnWave(this.wave.waveNumber);
      }
    } else {
      if (this.enemies.length === 0) {
        this.wave.isWaveActive = false;
        this.stats.wavesCleared++;
        sound.playVictory();

        if (this.wave.waveNumber >= this.wave.totalWaves && !this.isEndlessMode) {
          this.stop();
          this.callbacks.onVictory(this.generateFinalStats(true));
          return;
        }

        this.wave.waveNumber++;
        this.wave.waveDuration = this.isEndlessMode
          ? Math.max(25, 45 - Math.min(20, this.wave.waveNumber))
          : Math.max(30, 48 - this.wave.waveNumber * 2);
        this.wave.timeRemaining = this.wave.waveDuration;
      }
    }
  }

  public generateFinalStats(isVictory: boolean): RunStats {
    const finalStats: RunStats = { ...this.stats };

    // Calculate player's score
    const playerScore =
      (isVictory ? 500 : 0) +
      finalStats.enemiesDefeated * 25 +
      finalStats.antsHatched * 15 +
      finalStats.foodGathered * 2 +
      finalStats.buildingsConstructed * 40 +
      finalStats.wavesCleared * 100;

    finalStats.score = playerScore;

    const entries: PlayerLeaderboardEntry[] = [];

    // 1. Joueur
    entries.push({
      rank: 1,
      pseudo: this.playerPseudo || 'Ma Colonie',
      team: this.playerTeam,
      isPlayer: true,
      isWinner: isVictory,
      buildingsConstructed: finalStats.buildingsConstructed,
      economyGathered: finalStats.foodGathered,
      unitsProduced: finalStats.antsHatched,
      enemiesDefeated: finalStats.enemiesDefeated,
      score: playerScore,
    });

    // 2. Si PvP ou CTF, adversaires ou co-joueurs
    if (this.gameMode === 'pvp' || this.gameMode === 'ctf') {
      for (const q of this.pvpQueens) {
        if (q.team === this.playerTeam) continue;
        const rivalBuildings = Math.max(1, Math.round(finalStats.buildingsConstructed * (isVictory ? 0.7 : 1.25)));
        const rivalFood = Math.max(70, Math.round(finalStats.foodGathered * (isVictory ? 0.75 : 1.3)));
        const rivalUnits = Math.max(3, Math.round(finalStats.antsHatched * (isVictory ? 0.65 : 1.2)));
        const rivalKills = Math.max(0, Math.round(finalStats.enemiesDefeated * (isVictory ? 0.5 : 1.1)));
        const rivalScore =
          (!isVictory ? 500 : 0) +
          rivalKills * 25 +
          rivalUnits * 15 +
          rivalFood * 2 +
          rivalBuildings * 40;

        entries.push({
          rank: 2,
          pseudo: q.name || `Colonie ${q.team.toUpperCase()}`,
          team: q.team,
          isPlayer: false,
          isWinner: !isVictory,
          buildingsConstructed: rivalBuildings,
          economyGathered: rivalFood,
          unitsProduced: rivalUnits,
          enemiesDefeated: rivalKills,
          score: rivalScore,
        });
      }
    } else {
      // Mode Vagues / Survie Solo : Horde rivale insectoïde
      const hordeScore = finalStats.wavesCleared * 120 + finalStats.enemiesDefeated * 12;
      entries.push({
        rank: 2,
        pseudo: 'Horde Insectoïde',
        team: 'blue',
        isPlayer: false,
        isWinner: !isVictory,
        buildingsConstructed: 0,
        economyGathered: Math.round(finalStats.foodGathered * 0.4),
        unitsProduced: finalStats.enemiesDefeated + 4,
        enemiesDefeated: Math.max(0, finalStats.antsHatched - this.ants.filter((a) => a.hp > 0).length),
        score: hordeScore,
      });
    }

    // Trier les entrées : gagnants en premier, puis meilleur score
    entries.sort((a, b) => {
      if (a.isWinner !== b.isWinner) {
        return a.isWinner ? -1 : 1;
      }
      return b.score - a.score;
    });

    entries.forEach((e, idx) => {
      e.rank = idx + 1;
    });

    finalStats.leaderboard = entries;
    this.stats = finalStats;
    return finalStats;
  }

  private spawnWave(waveNum: number) {
    // Charge per-wave Storage Depot high-tier upkeep (tiers 5-7: 100/200/300 N)
    this.processStorageDepotWaveUpkeep();
    const spawns = generateWaveEnemies(waveNum);
    sound.playAlert();
    this.cameraShake = 5;

    for (const group of spawns) {
      for (let i = 0; i < group.count; i++) {
        // Enemies spawn around the perimeter of the central open zone or corners
        const spawnX = this.centerMinCol * TILE_SIZE + Math.random() * (this.centerMaxCol - this.centerMinCol) * TILE_SIZE;
        const spawnY = Math.random() < 0.5 ? this.centerMinRow * TILE_SIZE + 10 : this.centerMaxRow * TILE_SIZE - 10;

        const config = ENEMY_CONFIGS[group.type];
        const enemy: EnemyEntity = {
          id: `enemy_${group.type}_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 5)}`,
          type: group.type,
          name: config.name,
          x: spawnX,
          y: spawnY,
          vx: 0,
          vy: 0,
          radius: config.radius,
          angle: 0,
          speed: config.speed,
          maxHp: config.maxHp,
          hp: config.maxHp,
          damage: config.damage,
          range: config.range,
          attackCooldown: config.attackCooldown,
          lastAttackTime: 0,
          targetPos: null,
          targetAntId: null,
          targetBuildingId: null,
          spottedTargetType: null,
          visionRange: config.visionRange || 240,
          telegraphTimer: 0,
          isTelegraphing: false,
          hitFlashTimer: 0,
          bountyFood: config.bountyFood,
          armor: config.armor,
          fogTarget: new DynamicFogTarget(spawnX, spawnY),
        };

        this.enemies.push(enemy);
      }
    }
  }

  private triggerWorkerActionAnim(
    ant: AntEntity,
    kind: 'harvest' | 'deposit',
    faceX: number,
    faceY: number,
    pauseDuration: number
  ) {
    const now = performance.now() / 1000;
    if (kind === 'harvest') {
      ant.lastHarvestTime = now;
    } else {
      ant.lastDepositTime = now;
    }
    const fdx = faceX - ant.x;
    const fdy = faceY - ant.y;
    if (Math.hypot(fdx, fdy) > 0.5) {
      ant.angle = Math.atan2(fdy, fdx);
    }
    if (pauseDuration > 0) {
      ant.workerActionTimer = pauseDuration;
      ant.workerActionStartX = ant.x;
      ant.workerActionStartY = ant.y;
      ant.workerActionFaceX = faceX;
      ant.workerActionFaceY = faceY;
    }
  }

  private updateAnts(dt: number) {
    const queen = this.ants.find((a) => a.caste === 'queen');

    for (let i = this.ants.length - 1; i >= 0; i--) {
      const ant = this.ants[i];

      if (ant.hitFlashTimer > 0) ant.hitFlashTimer -= dt;

      if (ant.isTemporary && ant.tempLifetime !== undefined) {
        ant.tempLifetime -= dt;
        if (ant.tempLifetime <= 0) {
          ant.hp = 0;
        }
      }

      if (ant.hp <= 0 && ant.caste !== 'queen') {
        this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
        this.ants.splice(i, 1);
        continue;
      }

      const currentTile = this.getTileAtWorld(ant.x, ant.y);
      const isOnMucus = Boolean(currentTile && currentTile.hasMucus);
      const speed =
        ant.caste === 'spitter' && ant.spitterForm === 'heavy'
          ? calculateSpitterStats('heavy', this.upgrades).speed
          : calculateAntSpeed(ant.caste, this.upgrades, isOnMucus);
      ant.speed = speed;

      // Global Passive Vitality Regeneration for ALL units
      const regenPerSec = calculateUnitRegenPerSec(ant.caste, this.upgrades);
      if (regenPerSec > 0 && ant.hp > 0 && ant.hp < ant.maxHp) {
        ant.hp = Math.min(ant.maxHp, ant.hp + regenPerSec * dt);
      }

      // Active Egg Cocoon Metamorphosis (Form 1 Spitter -> Form 2 Heavy Artillery Spitter)
      if (ant.isMorphing) {
        ant.vx = 0;
        ant.vy = 0;
        ant.state = 'idle';
        ant.targetPos = null;
        ant.targetEntityId = null;
        ant.morphTimer = Math.max(0, (ant.morphTimer ?? 0) - dt);
        if (ant.morphTimer <= 0) {
          ant.isMorphing = false;
          ant.morphTimer = 0;
          ant.morphDuration = 0;
          ant.spitterForm = 'heavy';
          const heavyStats = calculateSpitterStats('heavy', this.upgrades);
          ant.maxHp = heavyStats.maxHp;
          ant.hp = Math.min(heavyStats.maxHp, ant.hp + HEAVY_SPITTER_HP_BONUS);
          ant.damage = heavyStats.damage;
          ant.range = heavyStats.range;
          ant.attackCooldown = heavyStats.attackCooldown;
          ant.speed = heavyStats.speed;
          ant.lastMorphCompleteTime = performance.now() / 1000;
          sound.playHatch();
          this.spawnParticleBurst(ant.x, ant.y, '#bef264', 18);
          this.spawnParticleBurst(ant.x, ant.y, '#facc15', 12);
          this.syncUIState();
        }
        continue;
      }

      // Queen Active Construction Order: move straight to blueprint and build on arrival (never distracted by auto-aggro)
      if (ant.caste === 'queen' && ant.activeBuildId) {
        const pending = this.pendingBuilds.find((pb) => pb.id === ant.activeBuildId);
        if (!pending) {
          ant.activeBuildId = null;
          this.advanceAntOrder(ant);
          continue;
        }

        const cfg = BUILDING_CONFIGS[pending.type];
        const buildReach = ant.radius + (cfg?.radius || 24) + TILE_SIZE * 0.75;
        const distToSite = Math.hypot(pending.worldX - ant.x, pending.worldY - ant.y);

        if (distToSite <= buildReach) {
          ant.activeBuildId = null;
          ant.targetPos = null;
          ant.state = 'idle';
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;
          this.completePendingBuild(pending.id);
          this.advanceAntOrder(ant);
        } else {
          const dest = ant.targetPos || { x: pending.worldX, y: pending.worldY };
          const nav = navigateUnitWithAvoidance(ant, dest, speed * dt, dt, this.mapTiles, Math.max(18, buildReach * 0.8));
          ant.state = 'moving';
          if (nav.moved) {
            ant.legPhase += dt * 16;
          }
          if (nav.arrived || Math.hypot(pending.worldX - ant.x, pending.worldY - ant.y) <= buildReach) {
            ant.activeBuildId = null;
            ant.targetPos = null;
            ant.state = 'idle';
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            this.completePendingBuild(pending.id);
            this.advanceAntOrder(ant);
          }
        }
        continue;
      }

      const isPlayerManualControl =
        ant.commandMode === 'move' ||
        ant.commandMode === 'hold' ||
        ant.commandMode === 'patrol' ||
        ant.commandMode === 'attack_move' ||
        ant.commandMode === 'attack_target';

      // Temporary Guard Behavior: autonomous defense when not overridden by player micro/disengage order
      if (ant.caste === 'temp_guard' && !isPlayerManualControl && !ant.hasManualOrder) {
        ant.carryingAmount = 0;
        ant.carryingType = null;
        ant.targetTileKey = null;

        // Auto target enemies within 400px
        let closestEnemy: EnemyEntity | null = null;
        let closestDist = 400;
        for (const enemy of this.enemies) {
          const dx = enemy.x - ant.x;
          const dy = enemy.y - ant.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < closestDist) {
            closestDist = d;
            closestEnemy = enemy;
          }
        }

        if (closestEnemy) {
          const dx = closestEnemy.x - ant.x;
          const dy = closestEnemy.y - ant.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          ant.angle = Math.atan2(dy, dx);
          if (dist > ant.range) {
            ant.state = 'moving';
            this.moveAntAvoidingWalls(ant, speed * dt);
            ant.legPhase += dt * 18;
          } else {
            ant.state = 'attacking';
            const now = performance.now() / 1000;
            if (now - ant.lastAttackTime >= ant.attackCooldown) {
              ant.lastAttackTime = now;
              sound.playBite();
              const guardDamage = Math.max(ant.damage, calculateAntDamage('temp_guard', this.upgrades));
              closestEnemy.hp -= Math.max(1, guardDamage - closestEnemy.armor);
              closestEnemy.hitFlashTimer = 0.08;
              this.spawnParticleBurst(closestEnemy.x, closestEnemy.y, '#facc15', 7);
            }
          }
        } else {
          // Patrol within 1 block of parent defense building
          const home = this.buildings.find((b) => b.id === ant.assignedBuildingId);
          if (home) {
            const dx = home.worldX - ant.x;
            const dy = home.worldY - ant.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 50) {
              ant.angle = Math.atan2(dy, dx);
              this.moveAntAvoidingWalls(ant, speed * dt);
              ant.legPhase += dt * 14;
            }
          }
        }
        continue;
      }

      // Active Resource Worker harvest/deposit animation pose pause: keeps worker facing
      // the resource node or nest while scooping into her back satchel or pouring food out.
      // Auto-cancels immediately on manual player commands or external repositioning (unit tests).
      if (ant.caste === 'worker' && ant.workerActionTimer && ant.workerActionTimer > 0) {
        const movedExternally =
          ant.workerActionStartX !== undefined &&
          ant.workerActionStartY !== undefined &&
          Math.hypot(ant.x - ant.workerActionStartX, ant.y - ant.workerActionStartY) > 14;
        const assignedNestDestroyed =
          Boolean(ant.assignedBuildingId) &&
          ant.workerRole !== 'storage_carrier' &&
          ant.workerRole !== 'support_supplier' &&
          !this.buildings.some((b) => b.id === ant.assignedBuildingId && b.hp > 0);
        if (isPlayerManualControl || ant.hasManualOrder || movedExternally || assignedNestDestroyed) {
          ant.workerActionTimer = 0;
        } else {
          ant.workerActionTimer = Math.max(0, ant.workerActionTimer - dt);
          if (ant.workerActionFaceX !== undefined && ant.workerActionFaceY !== undefined) {
            const fdx = ant.workerActionFaceX - ant.x;
            const fdy = ant.workerActionFaceY - ant.y;
            if (Math.hypot(fdx, fdy) > 0.5) {
              ant.angle = Math.atan2(fdy, fdx);
            }
          }
          continue;
        }
      }

      // Storage Depot Carrier Worker: collects buffered food from Forager Nests and delivers it to its Storage Depot
      if (ant.caste === 'worker' && ant.workerRole === 'storage_carrier' && ant.assignedBuildingId) {
        const homeDepot = this.buildings.find(
          (b) => b.id === ant.assignedBuildingId && b.type === 'storage_depot' && b.hp > 0
        );
        if (!homeDepot) {
          this.ants.splice(i, 1);
          continue;
        }
        if (!isPlayerManualControl && !ant.hasManualOrder) {
          if (ant.carryingAmount > 0) {
            const targetPos = { x: homeDepot.worldX, y: homeDepot.worldY };
            const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, homeDepot.radius + 10);
            if (nav.moved) ant.legPhase += dt * 15;
            if (nav.arrived) {
              const added = this.addColonyFood(ant.carryingAmount);
              if (added > 0) {
                ant.carryingAmount = Math.max(0, ant.carryingAmount - added);
                sound.playGather();
                this.spawnParticleBurst(homeDepot.worldX, homeDepot.worldY, '#f59e0b', 6);
                if (ant.carryingAmount <= 0) {
                  ant.carryingAmount = 0;
                  ant.carryingType = null;
                }
                this.triggerWorkerActionAnim(
                  ant,
                  'deposit',
                  homeDepot.worldX,
                  homeDepot.worldY,
                  ant.carryingAmount <= 0 ? 0.6 : 0
                );
              }
              ant.pathWaypoints = undefined;
              ant.pathIndex = 0;
            }
          } else {
            let bestHarvester: BuildingEntity | null = null;
            let bestScore = Infinity;
            for (const b of this.buildings) {
              if (
                b.type === 'harvester' &&
                b.hp > 0 &&
                (!ant.team || !b.team || b.team === ant.team) &&
                (b.localFood || 0) >= 1
              ) {
                const dist = Math.hypot(b.worldX - ant.x, b.worldY - ant.y);
                const score = dist - (b.localFood || 0) * 1.5;
                if (score < bestScore) {
                  bestScore = score;
                  bestHarvester = b;
                }
              }
            }
            if (bestHarvester) {
              const targetPos = { x: bestHarvester.worldX, y: bestHarvester.worldY };
              const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, bestHarvester.radius + 10);
              if (nav.moved) ant.legPhase += dt * 15;
              if (nav.arrived) {
                const available = Math.floor(bestHarvester.localFood || 0);
                const take = Math.min(STORAGE_CARRIER_CAPACITY, available);
                if (take > 0) {
                  bestHarvester.localFood = Math.max(0, (bestHarvester.localFood || 0) - take);
                  ant.carryingType = 'food';
                  ant.carryingAmount = take;
                  sound.playGather();
                  this.triggerWorkerActionAnim(ant, 'harvest', bestHarvester.worldX, bestHarvester.worldY, 0.68);
                }
                ant.pathWaypoints = undefined;
                ant.pathIndex = 0;
              }
            } else {
              // Idle near home depot when no harvester has buffered food
              const dHome = Math.hypot(homeDepot.worldX - ant.x, homeDepot.worldY - ant.y);
              if (dHome > homeDepot.radius + 26) {
                const nav = navigateUnitWithAvoidance(
                  ant,
                  { x: homeDepot.worldX, y: homeDepot.worldY },
                  speed * dt,
                  dt,
                  this.mapTiles,
                  homeDepot.radius + 18
                );
                if (nav.moved) ant.legPhase += dt * 12;
              }
            }
          }
          continue;
        }
      }

      // Support Bastion Supplier Worker: refills internalFood from nearest Storage Depot first,
      // falling back to nearest Forager Nest (localFood) in last resort!
      if (ant.caste === 'worker' && ant.workerRole === 'support_supplier' && ant.assignedBuildingId) {
        const homeBastion = this.buildings.find(
          (b) => b.id === ant.assignedBuildingId && b.type === 'support_bastion' && b.hp > 0
        );
        if (!homeBastion) {
          this.ants.splice(i, 1);
          continue;
        }
        if (!isPlayerManualControl && !ant.hasManualOrder) {
          const internalCap = calculateSupportInternalFoodCap(homeBastion);
          homeBastion.internalFoodCapacity = internalCap;
          const currentInternal = homeBastion.internalFood || 0;

          if (ant.carryingAmount > 0) {
            const targetPos = { x: homeBastion.worldX, y: homeBastion.worldY };
            const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, homeBastion.radius + 10);
            if (nav.moved) ant.legPhase += dt * 15;
            if (nav.arrived) {
              const room = Math.max(0, internalCap - currentInternal);
              const delivered = Math.min(ant.carryingAmount, room);
              if (delivered > 0) {
                homeBastion.internalFood = currentInternal + delivered;
                ant.carryingAmount = Math.max(0, ant.carryingAmount - delivered);
                sound.playGather();
                this.spawnParticleBurst(homeBastion.worldX, homeBastion.worldY, '#22d3ee', 6);
              }
              if (ant.carryingAmount <= 0.01) {
                ant.carryingAmount = 0;
                ant.carryingType = null;
              }
              if (delivered > 0) {
                this.triggerWorkerActionAnim(
                  ant,
                  'deposit',
                  homeBastion.worldX,
                  homeBastion.worldY,
                  ant.carryingAmount <= 0 ? 0.6 : 0
                );
              }
              ant.pathWaypoints = undefined;
              ant.pathIndex = 0;
            }
          } else if (currentInternal < internalCap - 0.5) {
            // Priority 1: Nearest Storage Depot (draws from colony food)
            let targetSource: BuildingEntity | null = null;
            let sourceKind: 'depot' | 'harvester' | null = null;

            if (this.colonyResources.food >= 1) {
              let minDepotDist = Infinity;
              for (const b of this.buildings) {
                if (
                  b.type === 'storage_depot' &&
                  b.hp > 0 &&
                  (!ant.team || !b.team || b.team === ant.team)
                ) {
                  const d = Math.hypot(b.worldX - ant.x, b.worldY - ant.y);
                  if (d < minDepotDist) {
                    minDepotDist = d;
                    targetSource = b;
                    sourceKind = 'depot';
                  }
                }
              }
            }

            // Priority 2 (Last Resort Fallback): Nearest Forager Nest with localFood > 0
            if (!targetSource) {
              let minHarvDist = Infinity;
              for (const b of this.buildings) {
                if (
                  b.type === 'harvester' &&
                  b.hp > 0 &&
                  (!ant.team || !b.team || b.team === ant.team) &&
                  (b.localFood || 0) >= 1
                ) {
                  const d = Math.hypot(b.worldX - ant.x, b.worldY - ant.y);
                  if (d < minHarvDist) {
                    minHarvDist = d;
                    targetSource = b;
                    sourceKind = 'harvester';
                  }
                }
              }
            }

            if (targetSource && sourceKind) {
              const targetPos = { x: targetSource.worldX, y: targetSource.worldY };
              const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, targetSource.radius + 10);
              if (nav.moved) ant.legPhase += dt * 15;
              if (nav.arrived) {
                const needed = Math.ceil(Math.max(0, internalCap - currentInternal));
                if (sourceKind === 'depot') {
                  const take = Math.min(SUPPORT_SUPPLIER_CAPACITY, Math.floor(this.colonyResources.food), needed);
                  if (take > 0) {
                    this.colonyResources.food -= take;
                    ant.carryingType = 'food';
                    ant.carryingAmount = take;
                    sound.playGather();
                    this.triggerWorkerActionAnim(ant, 'harvest', targetSource.worldX, targetSource.worldY, 0.68);
                  }
                } else {
                  const take = Math.min(SUPPORT_SUPPLIER_CAPACITY, Math.floor(targetSource.localFood || 0), needed);
                  if (take > 0) {
                    targetSource.localFood = Math.max(0, (targetSource.localFood || 0) - take);
                    ant.carryingType = 'food';
                    ant.carryingAmount = take;
                    sound.playGather();
                    this.triggerWorkerActionAnim(ant, 'harvest', targetSource.worldX, targetSource.worldY, 0.68);
                  }
                }
                ant.pathWaypoints = undefined;
                ant.pathIndex = 0;
              }
            } else {
              const dHome = Math.hypot(homeBastion.worldX - ant.x, homeBastion.worldY - ant.y);
              if (dHome > homeBastion.radius + 24) {
                const nav = navigateUnitWithAvoidance(
                  ant,
                  { x: homeBastion.worldX, y: homeBastion.worldY },
                  speed * dt,
                  dt,
                  this.mapTiles,
                  homeBastion.radius + 16
                );
                if (nav.moved) ant.legPhase += dt * 12;
              }
            }
          }
          continue;
        }
      }

      // Harvester Worker Behavior: ONLY workers assigned to harvesters harvest food automatically
      // When commanded manually by the player (e.g. Move / Disengage out of danger), obey player control first!
      if (ant.caste === 'worker' && ant.assignedBuildingId) {
        const homeBuilding = this.buildings.find((b) => b.id === ant.assignedBuildingId);
        if (homeBuilding && homeBuilding.hp > 0 && homeBuilding.mode === 'passive_siphon') {
          // Passive siphon mode recalls worker inside its building
          this.ants.splice(i, 1);
          continue;
        }

        const homeDestroyed = !homeBuilding || homeBuilding.hp <= 0;
        if (homeDestroyed) {
          // Orphaned Forager Worker: deliver carried food to another alive Forager Nest and then die;
          // if carrying no food OR no alive Forager Nest remains, die immediately even if carrying food.
          const aliveFriendlyNests = this.buildings.filter(
            (b) =>
              b.type === 'harvester' &&
              b.hp > 0 &&
              (!ant.team || !b.team || b.team === ant.team)
          );

          if (ant.carryingAmount <= 0 || aliveFriendlyNests.length === 0) {
            this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
            this.ants.splice(i, 1);
            continue;
          }

          ant.isCloaked = false;
          const depotActive = this.hasActiveStorageDepot(ant.team);
          let targetNest = selectSmartForagerDepositTarget(ant, this.buildings, this.ants, depotActive);
          if (!targetNest) {
            let bestDist = Infinity;
            for (const nest of aliveFriendlyNests) {
              const d = Math.hypot(nest.worldX - ant.x, nest.worldY - ant.y);
              if (d < bestDist) {
                bestDist = d;
                targetNest = nest;
              }
            }
          }

          if (!targetNest) {
            this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
            this.ants.splice(i, 1);
            continue;
          }

          if (ant.depositTargetBuildingId !== targetNest.id) {
            ant.depositTargetBuildingId = targetNest.id;
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
          }

          const targetPos = { x: targetNest.worldX, y: targetNest.worldY };
          const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, targetNest.radius + 10);
          if (nav.moved) {
            ant.legPhase += dt * 14;
          }
          if (nav.arrived) {
            if (depotActive) {
              const cap =
                targetNest.localFoodCapacity ||
                getHarvesterLocalFoodCap(targetNest.harvesterProductionLevel || 0);
              const room = Math.max(0, cap - (targetNest.localFood || 0));
              const stored = Math.min(ant.carryingAmount, room);
              if (stored > 0) {
                targetNest.localFood = (targetNest.localFood || 0) + stored;
                ant.carryingAmount = Math.max(0, ant.carryingAmount - stored);
                sound.playGather();
                this.spawnParticleBurst(targetNest.worldX, targetNest.worldY, '#10b981', 8);
              }
              if (ant.carryingAmount > 0) {
                const anotherOpenNest = aliveFriendlyNests.find((n) => {
                  if (n.id === targetNest!.id) return false;
                  const nCap = n.localFoodCapacity || getHarvesterLocalFoodCap(n.harvesterProductionLevel || 0);
                  return nCap - (n.localFood || 0) > 0;
                });
                if (anotherOpenNest) {
                  ant.depositTargetBuildingId = anotherOpenNest.id;
                  ant.pathWaypoints = undefined;
                  ant.pathIndex = 0;
                  continue;
                }
                if (stored <= 0) {
                  this.addColonyFood(ant.carryingAmount);
                  sound.playGather();
                  this.spawnParticleBurst(targetNest.worldX, targetNest.worldY, '#10b981', 6);
                }
              }
            } else {
              this.addColonyFood(ant.carryingAmount);
              sound.playGather();
              this.spawnParticleBurst(targetNest.worldX, targetNest.worldY, '#10b981', 8);
            }
            ant.carryingAmount = 0;
            ant.carryingType = null;
            ant.depositTargetBuildingId = undefined;
            this.spawnParticleBurst(ant.x, ant.y, '#e11d48', 8);
            this.ants.splice(i, 1);
            this.updateColonyPopulation();
          }
          continue;
        }

        // Cloaked status only when building is in stealth_worker mode!
        ant.isCloaked = homeBuilding.mode === 'stealth_worker';

        if (!isPlayerManualControl && !ant.hasManualOrder) {
          if (ant.carryingAmount > 0) {
            const depotActive = this.hasActiveStorageDepot(ant.team);
            // Smart deposit target: accounts for current localFood AND food already en route from other workers!
            const targetNest =
              selectSmartForagerDepositTarget(ant, this.buildings, this.ants, depotActive) ||
              homeBuilding;

            if (ant.depositTargetBuildingId !== targetNest.id) {
              ant.depositTargetBuildingId = targetNest.id;
              ant.pathWaypoints = undefined;
              ant.pathIndex = 0;
            }

            const targetPos = { x: targetNest.worldX, y: targetNest.worldY };
            const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, targetNest.radius + 10);
            if (nav.moved) {
              ant.legPhase += dt * 14;
            }
            if (nav.arrived) {
              if (depotActive) {
                const cap =
                  targetNest.localFoodCapacity ||
                  getHarvesterLocalFoodCap(targetNest.harvesterProductionLevel || 0);
                const room = Math.max(0, cap - (targetNest.localFood || 0));
                const stored = Math.min(ant.carryingAmount, room);
                if (stored > 0) {
                  targetNest.localFood = (targetNest.localFood || 0) + stored;
                  ant.carryingAmount = Math.max(0, ant.carryingAmount - stored);
                  sound.playGather();
                  this.spawnParticleBurst(targetNest.worldX, targetNest.worldY, '#10b981', 8);
                  if (ant.carryingAmount <= 0) {
                    ant.carryingAmount = 0;
                    ant.carryingType = null;
                    ant.depositTargetBuildingId = undefined;
                    this.triggerWorkerActionAnim(ant, 'deposit', targetNest.worldX, targetNest.worldY, 0.62);
                  } else {
                    // Partial deposit: keep exact remainder and immediately re-route to another open nest
                    ant.depositTargetBuildingId = undefined;
                    this.triggerWorkerActionAnim(ant, 'deposit', targetNest.worldX, targetNest.worldY, 0);
                  }
                } else {
                  // Target nest became full right before arrival: clear reservation to divert on next tick
                  ant.depositTargetBuildingId = undefined;
                }
              } else {
                this.addColonyFood(ant.carryingAmount);
                sound.playGather();
                this.spawnParticleBurst(targetNest.worldX, targetNest.worldY, '#10b981', 8);
                ant.carryingAmount = 0;
                ant.carryingType = null;
                ant.depositTargetBuildingId = undefined;
                this.triggerWorkerActionAnim(ant, 'deposit', targetNest.worldX, targetNest.worldY, 0.62);
              }
              ant.pathWaypoints = undefined;
              ant.pathIndex = 0;
            }
          } else {
            ant.depositTargetBuildingId = undefined;
            // Search closest active food node in central zone
            let closestRes: ResourceNode | null = null;
            let closestDist = Infinity;
            for (const res of this.resources) {
              if (res.amount > 0) {
                const dx = res.x - ant.x;
                const dy = res.y - ant.y;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d < closestDist) {
                  closestDist = d;
                  closestRes = res;
                }
              }
            }

            if (closestRes) {
              const targetPos = { x: closestRes.x, y: closestRes.y };
              const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, closestRes.radius + 8);
              if (nav.moved) {
                ant.legPhase += dt * 14;
              }
              if (nav.arrived) {
                // Harvest: base up to 10 food per trip, scaled by worker harvest upgrade AND origin building's personal x2/x4 tier!
                const harvestAmt = Math.min(closestRes.amount, WORKER_MAX_CARRY_CAPACITY);
                closestRes.amount -= harvestAmt;
                const prodMult = getHarvesterProductionMultiplier(homeBuilding.harvesterProductionLevel || 0);
                ant.carryingType = 'food';
                ant.carryingAmount = calculateWorkerHarvestYield(harvestAmt, this.upgrades) * prodMult;
                ant.depositTargetBuildingId = undefined;
                ant.pathWaypoints = undefined;
                ant.pathIndex = 0;
                sound.playGather();
                this.triggerWorkerActionAnim(ant, 'harvest', closestRes.x, closestRes.y, 0.74);

                if (closestRes.amount <= 0) {
                  this.resources = this.resources.filter((r) => r.id !== closestRes!.id);
                }
              }
            }
          }
          continue;
        }
      }

      // Any worker carrying harvest without an assigned active nest returns to the nearest Forager Nest (or Queen)
      // unless actively executing a manual disengage/move order
      if (ant.caste === 'worker' && ant.carryingAmount > 0 && !isPlayerManualControl && !ant.hasManualOrder) {
        const nearestNest = this.getNearestForagerNest(ant.x, ant.y, ant.team);
        const targetPos = nearestNest
          ? { x: nearestNest.worldX, y: nearestNest.worldY }
          : (() => {
              const queen = this.ants.find((a) => a.caste === 'queen' && (!ant.team || a.team === ant.team));
              return queen ? { x: queen.x, y: queen.y } : null;
            })();

        if (targetPos) {
          const nav = navigateUnitWithAvoidance(ant, targetPos, speed * dt, dt, this.mapTiles, 28);
          if (nav.moved) {
            ant.legPhase += dt * 14;
          }
          if (nav.arrived) {
            this.colonyResources.food += ant.carryingAmount;
            this.stats.foodGathered += ant.carryingAmount;
            sound.playGather();
            this.spawnParticleBurst(targetPos.x, targetPos.y, '#10b981', 8);
            ant.carryingAmount = 0;
            ant.carryingType = null;
            ant.state = 'idle';
            ant.targetPos = null;
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            this.triggerWorkerActionAnim(ant, 'deposit', targetPos.x, targetPos.y, 0.62);
          }
          continue;
        }
      }

      // Military units assigned to combat buildings (soldier, spitter, titan)
      // They NEVER harvest or carry resources!
      if (ant.caste !== 'worker') {
        ant.carryingAmount = 0;
        ant.carryingType = null;

        // Decrement autonomous patrol timer
        if (ant.patrolTimer && ant.patrolTimer > 0) {
          ant.patrolTimer -= dt;
        }

        // Autonomous Soldier Escort & Base Patrol system
        // Only active when unit is NOT executing a manual order, combat, or queued order
        if (
          ant.caste === 'soldier' &&
          !ant.hasManualOrder &&
          !isPlayerManualControl &&
          !ant.targetEntityId &&
          (!ant.orderQueue || ant.orderQueue.length === 0)
        ) {
          // Check for active surface workers (not cloaked / not underground)
          const activeSurfaceWorkers = this.ants.filter(
            (w) => w.caste === 'worker' && w.hp > 0 && (!ant.team || w.team === ant.team) && !w.isCloaked
          );

          if (activeSurfaceWorkers.length > 0) {
            // Workers are on the surface: soldier escorts closest worker to protect them!
            let closestWorker: AntEntity | null = null;
            let minWorkerDist = Infinity;
            for (const worker of activeSurfaceWorkers) {
              const d = Math.hypot(worker.x - ant.x, worker.y - ant.y);
              if (d < minWorkerDist) {
                minWorkerDist = d;
                closestWorker = worker;
              }
            }

            if (closestWorker) {
              // If far from worker (> 110px) or idle with expired patrol timer
              if (minWorkerDist > 110 || (!ant.targetPos && (ant.patrolTimer || 0) <= 0)) {
                const angle = Math.random() * Math.PI * 2;
                const escortDist = 45 + Math.random() * 35; // 45 to 80px perimeter around worker
                const candX = closestWorker.x + Math.cos(angle) * escortDist;
                const candY = closestWorker.y + Math.sin(angle) * escortDist;
                ant.targetPos = getWalkableTarget(candX, candY, ant.radius, this.mapTiles);
                ant.state = 'moving';
                ant.patrolTimer = 2.0 + Math.random() * 2.0; // 2-4 seconds patrol cycle
              }
            }
          } else {
            // No surface workers (workers underground / invisible or none exist):
            // Soldiers stay in the colony base and patrol inside the base
            const baseAnchor = (ant.assignedBuildingId && this.buildings.find((b) => b.id === ant.assignedBuildingId && b.hp > 0))
              ? { x: this.buildings.find((b) => b.id === ant.assignedBuildingId)!.worldX, y: this.buildings.find((b) => b.id === ant.assignedBuildingId)!.worldY }
              : this.getColonyBaseAnchor(ant.team);

            if (baseAnchor) {
              const distToBase = Math.hypot(baseAnchor.x - ant.x, baseAnchor.y - ant.y);
              // If outside base perimeter (> 95px) or idle with expired patrol timer
              if (distToBase > 95 || (!ant.targetPos && (ant.patrolTimer || 0) <= 0)) {
                const angle = Math.random() * Math.PI * 2;
                const patrolRadius = 20 + Math.random() * 55; // 20 to 75px inside base
                const candX = baseAnchor.x + Math.cos(angle) * patrolRadius;
                const candY = baseAnchor.y + Math.sin(angle) * patrolRadius;
                ant.targetPos = getWalkableTarget(candX, candY, ant.radius, this.mapTiles);
                ant.state = 'moving';
                ant.patrolTimer = 2.5 + Math.random() * 2.5; // 2.5-5 seconds
              }
            }
          }
        }
      }

      // Breaking burrow walls (Queen, Soldiers, Workers — cardinal AND diagonal touch reach)
      if (ant.targetTileKey) {
        const [tc, tr] = ant.targetTileKey.split(',').map(Number);
        const tile = this.getTile(tc, tr);

        if (!tile || !tile.blocked || tile.maxHp >= 9999 || !canCasteBreakWall(ant.caste)) {
          ant.targetTileKey = null;
          ant.state = 'idle';
          this.advanceAntOrder(ant);
        } else {
          const tileCenterX = tile.x + TILE_SIZE / 2;
          const tileCenterY = tile.y + TILE_SIZE / 2;
          const dx = tileCenterX - ant.x;
          const dy = tileCenterY - ant.y;

          if (!isWithinWallBreakReach(ant.x, ant.y, ant.radius, tile.x, tile.y, TILE_SIZE)) {
            ant.state = 'moving';
            const distEdge = distanceToTileBox(ant.x, ant.y, tile.x, tile.y, TILE_SIZE);
            if (distEdge > TILE_SIZE * 0.85) {
              const approach = ant.targetPos || this.getClosestWallApproachPoint(ant, tile);
              ant.targetPos = approach;
              const nav = navigateUnitWithAvoidance(ant, approach, speed * dt, dt, this.mapTiles, 8);
              if (nav.moved) {
                ant.legPhase += dt * 16;
              } else {
                // Close-in fallback toward the closest point on the wall edge/corner
                const cx = Math.max(tile.x, Math.min(ant.x, tile.x + TILE_SIZE));
                const cy = Math.max(tile.y, Math.min(ant.y, tile.y + TILE_SIZE));
                ant.angle = Math.atan2(cy - ant.y, cx - ant.x);
                this.moveAntAvoidingWalls(ant, speed * dt);
                ant.legPhase += dt * 16;
              }
            } else {
              // Final approach directly toward the closest point on the wall face or diagonal corner
              const cx = Math.max(tile.x, Math.min(ant.x, tile.x + TILE_SIZE));
              const cy = Math.max(tile.y, Math.min(ant.y, tile.y + TILE_SIZE));
              const angleToWall = Math.atan2(cy - ant.y, cx - ant.x);
              ant.angle = angleToWall;
              const step = speed * dt;
              const candX = ant.x + Math.cos(angleToWall) * step;
              const candY = ant.y + Math.sin(angleToWall) * step;
              const minTargetDist = ant.caste === 'queen' ? 19 : ant.radius + 1;
              const distToTarget = distanceToTileBox(candX, candY, tile.x, tile.y, TILE_SIZE);

              // Check clearance against all OTHER blocked tiles so the unit closes right up to the target block face
              let clearOfOtherWalls = distToTarget >= minTargetDist - 0.5;
              if (clearOfOtherWalls) {
                const checkR = ant.radius + 2;
                const minCol = Math.max(0, Math.floor((candX - checkR) / TILE_SIZE));
                const maxCol = Math.min(this.mapCols - 1, Math.floor((candX + checkR) / TILE_SIZE));
                const minRow = Math.max(0, Math.floor((candY - checkR) / TILE_SIZE));
                const maxRow = Math.min(this.mapRows - 1, Math.floor((candY + checkR) / TILE_SIZE));
                for (let r = minRow; r <= maxRow && clearOfOtherWalls; r++) {
                  for (let c = minCol; c <= maxCol; c++) {
                    if (c === tile.col && r === tile.row) continue;
                    const other = this.getTile(c, r);
                    if (other && other.blocked) {
                      if (distanceToTileBox(candX, candY, other.x, other.y, TILE_SIZE) < checkR) {
                        clearOfOtherWalls = false;
                        break;
                      }
                    }
                  }
                }
              }

              if (clearOfOtherWalls) {
                ant.x = candX;
                ant.y = candY;
              } else {
                this.moveAntAvoidingWalls(ant, step);
              }
              ant.legPhase += dt * 16;
            }
          } else {
            // Touching wall (head-on OR diagonal corner):
            // Queen in Mining Mode with >= 20 energy pulverizes instantly; otherwise breaks with upgraded damage (0 energy)
            if (ant.caste === 'queen' && this.queenMiningMode && (ant.energy || 0) >= 20) {
              this.breakWallBlockInstantly(ant, tile);
              ant.targetTileKey = null;
              ant.state = 'idle';
              this.advanceAntOrder(ant);
            } else {
              // Continuous wall-breaking scaled by colony damage upgrades (Soldiers, Workers, and Queen when not in Mining Mode)
              ant.state = 'digging';
              ant.angle = Math.atan2(dy, dx);
              const digPower = calculateWallBreakDps(ant.caste, this.upgrades) * dt;
              tile.hp -= digPower;

              if (Math.random() < 0.25) {
                sound.playDig();
                this.spawnParticleBurst(tileCenterX, tileCenterY, '#78350f', 3);
              }

              if (tile.hp <= 0) {
                tile.blocked = false;
                tile.hasMucus = true;
                tile.type = 'cleared';
                this.fogManager?.invalidateExplorationCache();
                this.fogDirty = true;
                this.stats.dirtExcavated++;
                this.stats.score += 20;

                sound.playDig();
                this.spawnParticleBurst(tileCenterX, tileCenterY, '#c084fc', 12);
                ant.targetTileKey = null;
                ant.state = 'idle';
                this.advanceAntOrder(ant);
              }
            }
          }
        }
        continue;
      }

      // Attacking enemies (or rival team ants in PvP / CTF)
      // STRICT DISENGAGE RULE (StarCraft II): when unit has an active 'move' command,
      // it NEVER gets sucked back into combat until it reaches its destination!
      const isStrictDisengageMove = ant.commandMode === 'move' && Boolean(ant.targetPos);
      const isHoldPosition = ant.commandMode === 'hold';
      const isAttackOrPatrolMove = ant.commandMode === 'attack_move' || ant.commandMode === 'patrol';

      let targetEnemy: EnemyEntity | null = null;
      let targetRivalAnt: AntEntity | null = null;

      if (!isStrictDisengageMove) {
        if (ant.targetEntityId) {
          targetEnemy = this.enemies.find((e) => e.id === ant.targetEntityId) || null;
          if (!targetEnemy && (this.gameMode === 'pvp' || this.gameMode === 'ctf')) {
            targetRivalAnt = this.ants.find((a) => a.id === ant.targetEntityId && a.team !== ant.team && a.hp > 0) || null;
          }
          if (!targetEnemy && !targetRivalAnt) {
            ant.targetEntityId = null;
            // On Attack-Move or Patrol, keep walking toward destination instead of cancelling the march!
            if (!isAttackOrPatrolMove && !isHoldPosition) {
              this.advanceAntOrder(ant);
            }
          } else if (isHoldPosition) {
            const ct = targetEnemy || targetRivalAnt;
            if (ct && Math.hypot(ct.x - ant.x, ct.y - ant.y) > ant.range + 6) {
              targetEnemy = null;
              targetRivalAnt = null;
              ant.targetEntityId = null;
            }
          }
        }

        if (!targetEnemy && !targetRivalAnt && ant.caste !== 'worker') {
          let closestDist = isHoldPosition
            ? ant.range + 6
            : isAttackOrPatrolMove
              ? Math.max(240, ant.range + 40)
              : ant.caste === 'spitter'
                ? Math.max(220, ant.range + 20)
                : 170;
          for (const enemy of this.enemies) {
            const dx = enemy.x - ant.x;
            const dy = enemy.y - ant.y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < closestDist) {
              closestDist = d;
              targetEnemy = enemy;
              ant.targetEntityId = enemy.id;
            }
          }

          // Also detect rival colony ants if no creature enemy is nearby
          if (!targetEnemy && (this.gameMode === 'pvp' || this.gameMode === 'ctf')) {
            for (const rival of this.ants) {
              if (rival.id === ant.id || rival.team === ant.team || rival.hp <= 0) continue;
              const dx = rival.x - ant.x;
              const dy = rival.y - ant.y;
              const d = Math.sqrt(dx * dx + dy * dy);
              if (d < closestDist) {
                closestDist = d;
                targetRivalAnt = rival;
                ant.targetEntityId = rival.id;
              }
            }
          }
        }
      } else {
        // Actively disengaging: make sure no stale combat target remains attached
        ant.targetEntityId = null;
      }

      const combatTarget = targetEnemy || targetRivalAnt;
      if (combatTarget) {
        const dx = combatTarget.x - ant.x;
        const dy = combatTarget.y - ant.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        ant.angle = Math.atan2(dy, dx);

        if (dist > ant.range) {
          if (isHoldPosition) {
            // Hold Position units NEVER break formation to chase enemies out of weapon range
            ant.vx = 0;
            ant.vy = 0;
            ant.state = 'idle';
          } else {
            const nav = navigateUnitWithAvoidance(
              ant,
              { x: combatTarget.x, y: combatTarget.y },
              speed * dt,
              dt,
              this.mapTiles,
              Math.max(12, ant.range * 0.8)
            );
            ant.state = 'moving';
            if (nav.moved) {
              ant.legPhase += dt * 18;
            }
          }
        } else {
          ant.state = 'attacking';
          const now = performance.now() / 1000;
          if (now - ant.lastAttackTime >= ant.attackCooldown) {
            ant.lastAttackTime = now;
            const dmg = calculateAntDamage(ant.caste, this.upgrades);

            const isFireMode = this.queenType === 'fire' || ant.queenType === 'fire';

            if (ant.caste === 'spitter') {
              sound.playAcidSpit();
              const isHeavy = ant.spitterForm === 'heavy';
              const spitterStats = calculateSpitterStats(
                isHeavy ? 'heavy' : 'base',
                this.upgrades
              );
              const spitterSpeed = isHeavy ? 320 : 370;
              const spitterLife = Math.max(0.85, (ant.range + 80) / spitterSpeed);
              const muzzleDist = isHeavy ? 14 : 10;
              const spawnX = ant.x + Math.cos(ant.angle) * muzzleDist;
              const spawnY = ant.y + Math.sin(ant.angle) * muzzleDist;
              this.projectiles.push({
                id: `proj_${Date.now()}_${Math.random()}`,
                x: spawnX,
                y: spawnY,
                vx: Math.cos(ant.angle) * spitterSpeed,
                vy: Math.sin(ant.angle) * spitterSpeed,
                speed: spitterSpeed,
                damage: spitterStats.damage,
                isFriendly: ant.team === this.playerTeam,
                type: isFireMode ? 'fire' : isHeavy ? 'acid_heavy' : 'acid',
                life: spitterLife,
                maxLife: spitterLife,
              });
              this.spawnParticleBurst(
                spawnX,
                spawnY,
                isFireMode ? '#f97316' : '#a3e635',
                isHeavy ? 10 : 6
              );
              if (isHeavy && !isFireMode) {
                this.spawnParticleBurst(spawnX, spawnY, '#facc15', 6);
              }
            } else if (ant.caste === 'titan' && isFireMode) {
              // TITAN CRACHEUR PYROMANE (Fire Queen Ranged Titan — balanced single scaling)
              sound.playAcidSpit();
              this.cameraShake = 3;
              const meteorSpeed = 380;
              const meteorLife = Math.max(0.9, (ant.range + 80) / meteorSpeed);
              this.projectiles.push({
                id: `proj_titan_meteor_${Date.now()}_${Math.random()}`,
                x: ant.x,
                y: ant.y,
                vx: Math.cos(ant.angle) * meteorSpeed,
                vy: Math.sin(ant.angle) * meteorSpeed,
                speed: meteorSpeed,
                damage: calculateFireTitanDamage(this.upgrades),
                isFriendly: ant.team === this.playerTeam,
                type: 'fire_meteor',
                life: meteorLife,
                maxLife: meteorLife,
              });
              this.spawnParticleBurst(ant.x, ant.y, '#ea580c', 12);
            } else {
              sound.playBite();
              const armor = 'armor' in combatTarget ? (combatTarget.armor || 0) : 0;
              // Standard Melee Titan crushes through 30% of enemy armor
              const effectiveArmor = ant.caste === 'titan' ? Math.floor(armor * 0.7) : armor;
              let effectiveDmg = Math.max(1, dmg - effectiveArmor);
              if ('caste' in combatTarget && this.isPlayerOwnedAnt(combatTarget)) {
                effectiveDmg = calculateIncomingDamage(effectiveDmg, combatTarget.caste, this.upgrades);
              }
              combatTarget.hp -= effectiveDmg;
              combatTarget.hitFlashTimer = 0.08;
              this.spawnParticleBurst(combatTarget.x, combatTarget.y, isFireMode ? '#f97316' : '#eab308', 5);

              if (ant.caste === 'titan') {
                this.cameraShake = 2;
                this.enemies.forEach((other) => {
                  if (other.id !== combatTarget.id) {
                    const odx = other.x - ant.x;
                    const ody = other.y - ant.y;
                    if (odx * odx + ody * ody < 75 * 75) {
                      other.hp -= Math.round(effectiveDmg * 0.45);
                      other.hitFlashTimer = 0.08;
                    }
                  }
                });
              }
            }
          }
        }
        continue;
      }

      // No combat target in range: clear lingering 'attacking' state when idle
      if (ant.state === 'attacking' && !ant.targetPos) {
        ant.state = 'idle';
      }

      // Moving to target position with dynamic A* pathfinding and obstacle avoidance
      if (ant.targetPos) {
        const nav = navigateUnitWithAvoidance(ant, ant.targetPos, speed * dt, dt, this.mapTiles, 10);
        if (nav.moved) {
          ant.state = 'moving';
          ant.legPhase += dt * 14;
        }
        if (nav.arrived) {
          // Multi-point Patrol loop (A -> B -> C -> D -> A)
          if (ant.commandMode === 'patrol' && ant.patrolWaypoints && ant.patrolWaypoints.length >= 2) {
            const nextIdx = ((ant.patrolWaypointIndex ?? 0) + 1) % ant.patrolWaypoints.length;
            ant.patrolWaypointIndex = nextIdx;
            const nextPt = ant.patrolWaypoints[nextIdx];
            ant.patrolTarget = { ...nextPt };
            ant.targetPos = { ...nextPt };
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            ant.state = 'moving';
            continue;
          }

          // StarCraft II 2-point Patrol loop: swap origin & destination seamlessly on arrival!
          if (ant.commandMode === 'patrol' && ant.patrolOrigin && ant.patrolTarget) {
            const prevOrigin = ant.patrolOrigin;
            ant.patrolOrigin = ant.patrolTarget;
            ant.patrolTarget = prevOrigin;
            ant.targetPos = { ...ant.patrolTarget };
            ant.pathWaypoints = undefined;
            ant.pathIndex = 0;
            ant.state = 'moving';
            continue;
          }

          ant.targetPos = null;
          ant.state = 'idle';
          ant.pathWaypoints = undefined;
          ant.pathIndex = 0;

          // Check if arrival completes a deposit at a Forager Nest or Queen
          if (ant.caste === 'worker' && ant.carryingAmount > 0) {
            const nearestNest = this.getNearestForagerNest(ant.x, ant.y, ant.team);
            const queen = this.ants.find((a) => a.caste === 'queen' && (!ant.team || a.team === ant.team));
            const isNearNest = nearestNest && Math.hypot(nearestNest.worldX - ant.x, nearestNest.worldY - ant.y) <= nearestNest.radius + 30;
            const isNearQueen = queen && Math.hypot(queen.x - ant.x, queen.y - ant.y) <= queen.radius + 30;
            if (isNearNest || isNearQueen) {
              if (isNearNest && nearestNest && this.hasActiveStorageDepot(nearestNest.team)) {
                const cap =
                  nearestNest.localFoodCapacity ||
                  getHarvesterLocalFoodCap(nearestNest.harvesterProductionLevel || 0);
                const room = Math.max(0, cap - (nearestNest.localFood || 0));
                const stored = Math.min(ant.carryingAmount, room);
                if (stored > 0) {
                  nearestNest.localFood = (nearestNest.localFood || 0) + stored;
                  ant.carryingAmount = Math.max(0, ant.carryingAmount - stored);
                  sound.playGather();
                  this.spawnParticleBurst(ant.x, ant.y, '#10b981', 8);
                  if (ant.carryingAmount <= 0) {
                    ant.carryingAmount = 0;
                    ant.carryingType = null;
                    ant.depositTargetBuildingId = undefined;
                  }
                  this.triggerWorkerActionAnim(
                    ant,
                    'deposit',
                    nearestNest.worldX,
                    nearestNest.worldY,
                    ant.carryingAmount <= 0 ? 0.62 : 0
                  );
                }
              } else {
                this.addColonyFood(ant.carryingAmount);
                sound.playGather();
                this.spawnParticleBurst(ant.x, ant.y, '#10b981', 8);
                ant.carryingAmount = 0;
                ant.carryingType = null;
                ant.depositTargetBuildingId = undefined;
                const faceX = isNearNest && nearestNest ? nearestNest.worldX : queen ? queen.x : ant.x;
                const faceY = isNearNest && nearestNest ? nearestNest.worldY : queen ? queen.y : ant.y;
                this.triggerWorkerActionAnim(ant, 'deposit', faceX, faceY, 0.62);
              }
            }
          }

          // Check if arrival completes a direct worker harvest command
          if (ant.targetEntityId && ant.caste === 'worker') {
            const res = this.resources.find((r) => r.id === ant.targetEntityId);
            if (res && res.amount > 0) {
              const harvestAmt = Math.min(res.amount, WORKER_MAX_CARRY_CAPACITY);
              res.amount -= harvestAmt;
              const originNest = ant.assignedBuildingId
                ? this.buildings.find((b) => b.id === ant.assignedBuildingId && b.type === 'harvester')
                : undefined;
              const prodMult = getHarvesterProductionMultiplier(originNest?.harvesterProductionLevel || 0);
              ant.carryingType = 'food';
              ant.carryingAmount = calculateWorkerHarvestYield(harvestAmt, this.upgrades) * prodMult;
              sound.playGather();
              this.triggerWorkerActionAnim(ant, 'harvest', res.x, res.y, 0.74);
              if (res.amount <= 0) {
                this.resources = this.resources.filter((r) => r.id !== res.id);
              }
              // Automatically route to the nearest Forager Nest to deposit
              const nearestNest = this.getNearestForagerNest(ant.x, ant.y, ant.team);
              if (nearestNest) {
                ant.targetPos = { x: nearestNest.worldX, y: nearestNest.worldY };
                ant.state = 'moving';
              }
            }
          }

          ant.targetEntityId = null;
          this.advanceAntOrder(ant);
        }
      }
    }

    // Horde crowd separation pass: prevent units from stacking on top of each other
    // Cloaked (burrowed / enfoui) workers AND the Queen have ZERO collision!
    const antCount = this.ants.length;
    for (let i = 0; i < antCount; i++) {
      const a1 = this.ants[i];
      if (a1.hp <= 0 || a1.isCloaked || a1.caste === 'queen') continue;

      for (let j = i + 1; j < antCount; j++) {
        const a2 = this.ants[j];
        if (a2.hp <= 0 || a2.isCloaked || a2.caste === 'queen') continue;

        const dx = a2.x - a1.x;
        const dy = a2.y - a1.y;
        const distSq = dx * dx + dy * dy;
        const minDistance = a1.radius + a2.radius + 1;

        if (distSq < minDistance * minDistance && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const overlap = (minDistance - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;

          if (a1.commandMode !== 'hold') {
            const p1x = a1.x - nx * overlap * 0.35;
            const p1y = a1.y - ny * overlap * 0.35;
            if (isCircleWalkable(p1x, p1y, a1.radius, this.mapTiles, 1)) {
              a1.x = p1x;
              a1.y = p1y;
            }
          }

          if (a2.commandMode !== 'hold') {
            const p2x = a2.x + nx * overlap * 0.35;
            const p2y = a2.y + ny * overlap * 0.35;
            if (isCircleWalkable(p2x, p2y, a2.radius, this.mapTiles, 1)) {
              a2.x = p2x;
              a2.y = p2y;
            }
          }
        }
      }
    }
  }

  private moveAntAvoidingWalls(ant: AntEntity, step: number) {
    const contour = calculateContourStep(ant.x, ant.y, ant.angle, step, ant.radius, this.mapTiles);
    if (contour.moved) {
      ant.x = contour.x;
      ant.y = contour.y;
      ant.angle = contour.angle;
    }
  }

  private updateEnemies(dt: number) {
    const queen = this.ants.find((a) => a.caste === 'queen');

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];

      if (enemy.hitFlashTimer > 0) enemy.hitFlashTimer -= dt;

      // Dynamic FogTarget update for culling
      if (this.fogManager) {
        if (!enemy.fogTarget) {
          enemy.fogTarget = new DynamicFogTarget(enemy.x, enemy.y);
        }
        enemy.fogTarget.setPosition(enemy.x, enemy.y);
        enemy.fogTarget.updateFogVisibility(this.fogManager);
      }

      if (enemy.hp <= 0) {
        const isBoss = enemy.type === 'mantis_boss' || enemy.type === 'termite_queen' || enemy.type === 'beetle_boss';
        sound.playDeath(isBoss);
        this.cameraShake = isBoss ? 8 : 3;
        this.hitstopTimer = isBoss ? 0.06 : 0.02;

        this.spawnParticleBurst(enemy.x, enemy.y, '#84cc16', isBoss ? 30 : 12);
        this.addColonyFood(enemy.bountyFood);
        this.stats.enemiesDefeated++;
        this.stats.score += isBoss ? 800 : 150;

        this.enemies.splice(i, 1);
        continue;
      }

      // Check Slow Mucus Aura from Defense Nests
      let isSlowed = false;
      for (const b of this.buildings) {
        if (b.type === 'defense_nest' && b.hasSlowUpgrade) {
          const dx = b.worldX - enemy.x;
          const dy = b.worldY - enemy.y;
          if (dx * dx + dy * dy <= b.slowRadius * b.slowRadius) {
            isSlowed = true;
            break;
          }
        }
      }

      const effectiveSpeed = calculateEnemyEffectiveSpeed(enemy.speed, isSlowed);
      const visionR = enemy.visionRange || 240;

      // Target selection: Defend against attacking ant, or scan field of vision (Champ de Vision) for ants & buildings
      let targetEntity: { x: number; y: number; hp: number } | null = null;
      let targetBuilding: BuildingEntity | null = null;
      let targetAnt: AntEntity | null = null;
      let targetRadius = 14;

      // 1. Defend against attacking ant (ignore cloaked workers!)
      if (enemy.targetAntId) {
        const ant = this.ants.find((a) => a.id === enemy.targetAntId && !a.isCloaked && a.hp > 0);
        if (ant) {
          targetEntity = ant;
          targetAnt = ant;
          targetRadius = ant.radius;
          enemy.spottedTargetType = 'ant';
        } else {
          enemy.targetAntId = null;
        }
      }

      // 2. Scan field of vision (Champ de Vision) with Line of Sight for closest ant or building
      if (!targetEntity) {
        let closestDist = visionR;

        // Check uncloaked friendly ants in vision
        for (const ant of this.ants) {
          if (ant.isCloaked || ant.hp <= 0) continue;
          const d = Math.hypot(ant.x - enemy.x, ant.y - enemy.y);
          if (d < closestDist && hasLineOfSight(enemy.x, enemy.y, ant.x, ant.y, this.mapTiles)) {
            closestDist = d;
            targetEntity = ant;
            targetAnt = ant;
            targetBuilding = null;
            targetRadius = ant.radius;
            enemy.targetAntId = ant.id;
            enemy.targetBuildingId = null;
            enemy.spottedTargetType = 'ant';
          }
        }

        // Check buildings in field of vision ("les unités ennemi doive pouvoir casser les bâtiments si il son dans leurs chants de Vision")
        for (const b of this.buildings) {
          if (b.hp <= 0) continue;
          const d = Math.hypot(b.worldX - enemy.x, b.worldY - enemy.y);
          if (d < closestDist && hasLineOfSight(enemy.x, enemy.y, b.worldX, b.worldY, this.mapTiles)) {
            closestDist = d;
            targetEntity = { x: b.worldX, y: b.worldY, hp: b.hp };
            targetBuilding = b;
            targetAnt = null;
            targetRadius = b.radius || 20;
            enemy.targetAntId = null;
            enemy.targetBuildingId = b.id;
            enemy.spottedTargetType = 'building';
          }
        }
      }

      // 3. Otherwise seek Queen or central objective
      if (!targetEntity) {
        if (queen && queen.hp > 0) {
          targetEntity = queen;
          targetAnt = queen;
          targetRadius = queen.radius;
        } else {
          targetEntity = { x: this.worldWidth / 2, y: this.worldHeight / 2, hp: 100 };
          targetRadius = 15;
        }
        enemy.spottedTargetType = null;
      }

      const dx = targetEntity.x - enemy.x;
      const dy = targetEntity.y - enemy.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const effectiveAttackRange = enemy.range + targetRadius * 0.75;

      if (dist > effectiveAttackRange) {
        // AI Contouring around walls using A* pathfinding and tangential steering!
        if (!enemy.pathTimer) enemy.pathTimer = 0;
        enemy.pathTimer -= dt;

        if (enemy.pathTimer <= 0 || !enemy.pathWaypoints || enemy.pathWaypoints.length === 0) {
          enemy.pathWaypoints = findAStarPath(enemy.x, enemy.y, targetEntity.x, targetEntity.y, this.mapTiles);
          enemy.pathTimer = 0.35 + Math.random() * 0.15;
        }

        // Steer towards next waypoint
        let moveTarget: { x: number; y: number } = targetEntity;
        if (enemy.pathWaypoints && enemy.pathWaypoints.length > 0) {
          const wp = enemy.pathWaypoints[0];
          const wDistSq = (wp.x - enemy.x) * (wp.x - enemy.x) + (wp.y - enemy.y) * (wp.y - enemy.y);
          if (wDistSq < 400) { // within 20px
            enemy.pathWaypoints.shift();
          }
          if (enemy.pathWaypoints.length > 0) {
            moveTarget = enemy.pathWaypoints[0];
          }
        }

        const moveDx = moveTarget.x - enemy.x;
        const moveDy = moveTarget.y - enemy.y;
        const desiredAngle = Math.atan2(moveDy, moveDx);

        const stepResult = calculateContourStep(
          enemy.x,
          enemy.y,
          desiredAngle,
          effectiveSpeed * dt,
          enemy.radius,
          this.mapTiles
        );

        enemy.x = stepResult.x;
        enemy.y = stepResult.y;
        enemy.angle = stepResult.angle;
      } else {
        // Attack Target (Ant or Building)
        if (enemy.type === 'spitter_bug') {
          if (!enemy.shootCooldownTimer) enemy.shootCooldownTimer = 0;
          enemy.shootCooldownTimer -= dt;
          if (enemy.shootCooldownTimer <= 0) {
            enemy.shootCooldownTimer = enemy.attackCooldown;
            sound.playAcidSpit();
            const angle = Math.atan2(targetEntity.y - enemy.y, targetEntity.x - enemy.x);
            this.projectiles.push({
              id: `proj_enemy_${Date.now()}_${Math.random()}`,
              x: enemy.x,
              y: enemy.y,
              vx: Math.cos(angle) * 260,
              vy: Math.sin(angle) * 260,
              speed: 260,
              damage: enemy.damage,
              isFriendly: false,
              type: 'acid',
              life: 0.8,
              maxLife: 0.8,
            });
            this.spawnParticleBurst(enemy.x, enemy.y, '#a3e635', 6);
          }
        } else {
          const now = performance.now() / 1000;
          if (!enemy.isTelegraphing && now - enemy.lastAttackTime >= enemy.attackCooldown) {
            enemy.isTelegraphing = true;
            enemy.telegraphTimer = 0.35;
          }

          if (enemy.isTelegraphing) {
            enemy.telegraphTimer -= dt;
            if (enemy.telegraphTimer <= 0) {
              enemy.isTelegraphing = false;
              enemy.lastAttackTime = now;

              sound.playBite();
              if (targetBuilding) {
                // Break / damage the building (passes through Support Bastion shield mitigation!)
                this.applyDamageToBuilding(targetBuilding, enemy.damage);
                if (targetBuilding.hp <= 0) {
                  enemy.targetBuildingId = null;
                  enemy.spottedTargetType = null;
                }
              } else if (targetAnt) {
                const caste = targetAnt.caste || 'worker';
                const reducedDmg = calculateIncomingDamage(enemy.damage, caste, this.upgrades);
                targetAnt.hp -= reducedDmg;
                this.spawnParticleBurst(targetAnt.x, targetAnt.y, '#ef4444', 6);

                if (targetAnt === queen) {
                  this.cameraShake = 6;
                  sound.playAlert();
                }
              }
            }
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    const queen = this.ants.find((a) => a.caste === 'queen');

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      let hit = false;
      if (p.isFriendly) {
        for (const enemy of this.enemies) {
          const dx = enemy.x - p.x;
          const dy = enemy.y - p.y;
          if (dx * dx + dy * dy <= (enemy.radius + 6) * (enemy.radius + 6)) {
            hit = true;
            const mitigatedDmg = calculateProjectileDamageAfterArmor(p.damage, enemy.armor || 0);
            enemy.hp -= mitigatedDmg;
            enemy.hitFlashTimer = 0.08;

            if (p.type === 'fire_meteor') {
              // Titan Cracheur Pyromane explosive area blast (balanced 80px @ 35%)
              this.cameraShake = 4;
              sound.playDig();
              this.spawnParticleBurst(enemy.x, enemy.y, '#ea580c', 16);
              this.spawnParticleBurst(enemy.x, enemy.y, '#fbbf24', 10);
              this.enemies.forEach((other) => {
                if (other.id !== enemy.id) {
                  const odx = other.x - enemy.x;
                  const ody = other.y - enemy.y;
                  if (odx * odx + ody * ody < 80 * 80) {
                    const splashDmg = calculateProjectileDamageAfterArmor(Math.round(p.damage * 0.35), other.armor || 0);
                    other.hp -= splashDmg;
                    other.hitFlashTimer = 0.08;
                  }
                }
              });
            } else if (p.type === 'acid_heavy') {
              // Heavy Artillery Spitter dorsal mortar splash blast (62px @ 45%)
              this.cameraShake = 2.5;
              this.spawnParticleBurst(enemy.x, enemy.y, '#bef264', 14);
              this.spawnParticleBurst(enemy.x, enemy.y, '#facc15', 9);
              this.enemies.forEach((other) => {
                if (other.id !== enemy.id) {
                  const odx = other.x - enemy.x;
                  const ody = other.y - enemy.y;
                  if (odx * odx + ody * ody < HEAVY_SPITTER_SPLASH_RADIUS * HEAVY_SPITTER_SPLASH_RADIUS) {
                    const splashDmg = calculateProjectileDamageAfterArmor(
                      Math.round(p.damage * HEAVY_SPITTER_SPLASH_RATIO),
                      other.armor || 0
                    );
                    other.hp -= splashDmg;
                    other.hitFlashTimer = 0.08;
                  }
                }
              });
            } else if (p.type === 'fire') {
              this.spawnParticleBurst(enemy.x, enemy.y, '#f97316', 8);
              this.spawnParticleBurst(enemy.x, enemy.y, '#fbbf24', 5);
            } else if (p.type === 'spine') {
              this.spawnParticleBurst(enemy.x, enemy.y, '#fbbf24', 7);
              this.spawnParticleBurst(enemy.x, enemy.y, '#ea580c', 4);
            } else {
              this.spawnParticleBurst(enemy.x, enemy.y, '#a3e635', 7);
              this.spawnParticleBurst(enemy.x, enemy.y, '#fde047', 4);
            }
            break;
          }
        }
      } else {
        // Enemy projectile: hits friendly ants or buildings! (Burrowed ants have zero collision)
        for (const ant of this.ants) {
          if (ant.hp <= 0 || ant.isCloaked) continue;
          const dx = ant.x - p.x;
          const dy = ant.y - p.y;
          if (dx * dx + dy * dy <= (ant.radius + 6) * (ant.radius + 6)) {
            hit = true;
            const reducedDmg = calculateIncomingDamage(p.damage, ant.caste, this.upgrades);
            ant.hp -= reducedDmg;
            ant.hitFlashTimer = 0.08;
            this.spawnParticleBurst(ant.x, ant.y, '#ef4444', 6);
            if (ant === queen) {
              this.cameraShake = 5;
              sound.playAlert();
            }
            break;
          }
        }

        if (!hit) {
          for (const b of this.buildings) {
            if (b.hp <= 0) continue;
            const dx = b.worldX - p.x;
            const dy = b.worldY - p.y;
            if (dx * dx + dy * dy <= (b.radius + 6) * (b.radius + 6)) {
              hit = true;
              this.applyDamageToBuilding(b, p.damage);
              break;
            }
          }
        }
      }

      if (hit || p.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  // Canvas Rendering
  private getRenderState(): RenderContextState {
    return {
      time: typeof performance !== 'undefined' ? performance.now() * 0.001 : Date.now() * 0.001,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      cameraZoom: this.cameraZoom,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      worldWidth: this.worldWidth,
      worldHeight: this.worldHeight,
      queenType: this.queenType,
      selectedBuildingId: this.selectedBuilding?.id ?? null,
    };
  }

  private render() {
    const ctx = this.ctx;
    const cw = this.viewWidth;
    const ch = this.viewHeight;

    let shakeX = 0;
    let shakeY = 0;
    if ((this.settings?.screenShake ?? true) && this.cameraShake > 0) {
      shakeX = (Math.random() - 0.5) * this.cameraShake * 4;
      shakeY = (Math.random() - 0.5) * this.cameraShake * 4;
    }

    // 3D WebGL Rendering Pipeline + Crisp Transparent 2D Tactical Overlay
    if (this.threeRenderer) {
      let buildPreview: {
        type: BuildingType;
        col: number;
        row: number;
        tileWidth: number;
        tileHeight: number;
        canBuild: boolean;
      } | null = null;

      if (this.buildMode) {
        const cfg = BUILDING_CONFIGS[this.buildMode];
        if (cfg) {
          const wp = this.screenToWorld(this.mouseX, this.mouseY);
          const tile = this.getTileAtWorld(wp.x, wp.y);
          if (tile) {
            const check = canPlaceBuildingOnGrid(
              this.buildMode,
              tile.col,
              tile.row,
              this.colonyResources,
              (c, r) => this.getTile(c, r),
              this.buildings,
              {
                existingStorageCount: this.getPlayerStorageDepotCount(true),
                existingHarvesterCount: this.getPlayerHarvesterCount(true),
              }
            );
            buildPreview = {
              type: this.buildMode,
              col: tile.col,
              row: tile.row,
              tileWidth: cfg.tileWidth,
              tileHeight: cfg.tileHeight,
              canBuild: check.canPlace,
            };
          }
        }
      }

      this.threeRenderer.syncAndRender({
        dt: this.lastFrameDt,
        elapsedTime: this.stats.elapsedTime,
        cameraX: this.cameraX,
        cameraY: this.cameraY,
        cameraZoom: this.cameraZoom,
        viewWidth: cw,
        viewHeight: ch,
        shakeX,
        shakeY,
        mapCols: this.mapCols,
        mapRows: this.mapRows,
        worldWidth: this.worldWidth,
        worldHeight: this.worldHeight,
        mapTiles: this.mapTiles,
        ants: this.ants,
        enemies: this.enemies,
        buildings: this.buildings,
        resources: this.resources,
        projectiles: this.projectiles,
        particles: this.particles,
        beacons: this.beacons,
        pendingBuilds: this.pendingBuilds,
        selectedBuildingId: this.selectedBuilding?.id ?? null,
        queenType: this.queenType,
        gameMode: this.gameMode,
        playerTeam: this.playerTeam,
        ctfState: this.ctfState,
        isFogOfWarEnabled: this.isFogOfWarEnabled,
        fogManager: this.fogManager,
        buildPreview,
      });

      this.render3DTacticalOverlay(ctx, cw, ch, buildPreview);
      return;
    }

    const renderState = this.getRenderState();

    ctx.save();
    ctx.fillStyle = '#070504';
    ctx.fillRect(0, 0, cw, ch);

    ctx.translate(shakeX, shakeY);
    ctx.scale(this.cameraZoom, this.cameraZoom);
    ctx.translate(-this.cameraX, -this.cameraY);

    // 1. Render High-Craft Map Tiles (Pre-baked textures, 3D walls, AO cast shadows)
    this.renderTiles(ctx, renderState);

    // 2. Render Dynamic Central Resources
    this.renderResources(ctx, renderState);

    // 2.5 Render Sacred CTF Flag
    if (this.gameMode === 'ctf') {
      this.renderCTFFlag(ctx);
    }

    // 3. Render Sculpted Colony Buildings
    this.renderBuildings(ctx, renderState);

    // 3.5 Render Pending Queen Construction Blueprints
    if (this.pendingBuilds.length > 0) {
      this.renderPendingBuilds(ctx);
    }

    // 4. Render Beacons
    this.renderBeacons(ctx);

    // 5. Render Articulated Ants
    this.renderAnts(ctx, renderState);

    // 5.5 Render Shift-queued Waypoint Paths
    this.renderWaypoints(ctx);

    // 6. Render Distinct Predator Enemies
    this.renderEnemies(ctx, renderState);

    // 7. Render Projectiles & Particles
    this.renderProjectiles(ctx);
    this.renderParticles(ctx);

    // 7.25. Additive Bioluminescent & Volcanic Lighting Pass
    this.gfx.renderDynamicLighting(ctx, this.ants, this.buildings, renderState);

    // 7.5. Dynamic Subterranean Fog of War
    if (this.isFogOfWarEnabled) {
      this.renderFogOfWar(ctx);
    }

    // 8. Building Placement Ghost
    if (this.buildMode) {
      this.renderBuildGhost(ctx);
    }

    // 9. Box Selection Marquee
    if (this.isMouseDownLeft && this.boxSelectStart) {
      const currentWorld = this.screenToWorld(this.mouseX, this.mouseY);
      const minX = Math.min(this.boxSelectStart.x, currentWorld.x);
      const minY = Math.min(this.boxSelectStart.y, currentWorld.y);
      const width = Math.abs(currentWorld.x - this.boxSelectStart.x);
      const height = Math.abs(currentWorld.y - this.boxSelectStart.y);

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.5 / this.cameraZoom;
      ctx.strokeRect(minX, minY, width, height);

      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fillRect(minX, minY, width, height);
    }

    ctx.restore();

    // 10. Screen-Space Atmospheric Cavern Spores & Cinematic Edge Vignette
    this.gfx.renderAtmosphereOverlay(ctx, renderState);
  }

  /**
   * Renders crisp 2D screen-space RTS tactical elements (health bars, order waypoints,
   * selection marquee, Titan progress, CTF relic tag) projected directly over the 3D scene.
   */
  private render3DTacticalOverlay(
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    buildPreview: {
      type: BuildingType;
      col: number;
      row: number;
      tileWidth: number;
      tileHeight: number;
      canBuild: boolean;
    } | null
  ) {
    const tr = this.threeRenderer;
    if (!tr) return;

    ctx.clearRect(0, 0, cw, ch);
    ctx.save();

    // 0.5. Support Bastion Shield Link Beams & Adjacent Link-Mode Highlights
    const nowSec = Date.now() / 1000;
    const pulseT = 0.5 + 0.5 * Math.sin(Date.now() / 220);
    for (const sb of this.buildings) {
      if (sb.type !== 'support_bastion' || sb.hp <= 0) continue;
      const isFocused =
        this.supportLinkSourceId === sb.id ||
        this.selectedBuilding?.id === sb.id ||
        Boolean(this.selectedBuilding && sb.linkedBuildingIds?.includes(this.selectedBuilding.id));
      const linkedIds = sb.linkedBuildingIds || [];
      if (linkedIds.length === 0 && this.supportLinkSourceId !== sb.id) continue;

      const hasFuel = !sb.isConstructing && (sb.internalFood || 0) > 0;
      const sbPos = tr.worldToScreen(sb.worldX, sb.worldY, 26);

      // In 3D Cinéma, physical 3D Viscous Armored Bio-Links render the connections directly in world space.
      // Only draw crisp tactical selection rings when the Support Bastion or a linked target is selected/linking.
      if (isFocused && sbPos.visible) {
        for (const targetId of linkedIds) {
          const tb = this.buildings.find((b) => b.id === targetId && b.hp > 0);
          if (!tb) continue;
          const tbPos = tr.worldToScreen(tb.worldX, tb.worldY, 22);
          if (!tbPos.visible) continue;

          ctx.save();
          ctx.beginPath();
          ctx.arc(tbPos.x, tbPos.y, 18 + pulseT * 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = hasFuel ? 'rgba(251, 191, 36, 0.78)' : 'rgba(148, 163, 184, 0.62)';
          ctx.lineWidth = 1.8;
          if (!hasFuel) ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // Highlight every valid adjacent friendly building when Link Mode is active for this Support Bastion
      if (this.supportLinkSourceId === sb.id) {
        for (const cand of this.buildings) {
          if (cand.id === sb.id || cand.hp <= 0) continue;
          if (sb.team && cand.team && sb.team !== cand.team) continue;
          if (!areBuildingsAdjacentOneTile(sb, cand)) continue;
          const cp = tr.worldToScreen(cand.worldX, cand.worldY, 16);
          if (!cp.visible) continue;
          const alreadyLinked = linkedIds.includes(cand.id);
          ctx.save();
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 24 + pulseT * 4, 0, Math.PI * 2);
          ctx.strokeStyle = alreadyLinked ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 2.4;
          ctx.setLineDash(alreadyLinked ? [] : [5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = alreadyLinked ? 'rgba(251, 191, 36, 0.16)' : 'rgba(56, 189, 248, 0.14)';
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 0c. Classic Rally Point (Amber/Gold) & Multi-Point Patrol Route (Sky-Blue A -> B -> C -> D -> A)
    for (const b of this.buildings) {
      if (b.hp <= 0 || !isUnitProductionBuilding(b.type)) continue;
      const isSelected = this.selectedBuilding?.id === b.id;
      const isPlacing = this.rallyPointSourceId === b.id;
      if (!isSelected && !isPlacing) continue;

      const startPt = tr.worldToScreen(b.worldX, b.worldY, 16);
      if (!startPt.visible) continue;

      const drawAnimatedVector = (
        fromPt: { x: number; y: number },
        toPt: { x: number; y: number },
        strokeColor: string,
        chevronColor: string,
        lineWidth: number,
        dash: number[] = [8, 6]
      ) => {
        const dx = toPt.x - fromPt.x;
        const dy = toPt.y - fromPt.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 6) return;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fromPt.x, fromPt.y);
        ctx.lineTo(toPt.x, toPt.y);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineWidth;
        ctx.setLineDash(dash);
        ctx.lineDashOffset = -nowSec * 36;
        ctx.stroke();
        ctx.setLineDash([]);

        const angle = Math.atan2(dy, dx);
        const chevronCount = Math.max(1, Math.min(4, Math.floor(dist / 78)));
        for (let i = 0; i < chevronCount; i++) {
          const frac = (i / chevronCount + nowSec * 0.45) % 1;
          const cx = fromPt.x + dx * frac;
          const cy = fromPt.y + dy * frac;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.moveTo(-5, -4);
          ctx.lineTo(2, 0);
          ctx.lineTo(-5, 4);
          ctx.strokeStyle = chevronColor;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      };

      const drawClassicRallyFlag = (destWorldX: number, destWorldY: number, isPreview: boolean) => {
        const endPt = tr.worldToScreen(destWorldX, destWorldY, 6);
        if (!endPt.visible) return;

        drawAnimatedVector(
          startPt,
          endPt,
          isPreview ? 'rgba(251, 191, 36, 0.55)' : 'rgba(251, 191, 36, 0.92)',
          isPreview ? 'rgba(254, 243, 199, 0.65)' : '#fef3c7',
          isPreview ? 2 : 2.6
        );

        ctx.save();
        const ringR = 11 + pulseT * 4;
        ctx.beginPath();
        ctx.arc(endPt.x, endPt.y, ringR, 0, Math.PI * 2);
        ctx.fillStyle = isPreview ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.24)';
        ctx.fill();
        ctx.strokeStyle = isPreview ? 'rgba(252, 211, 77, 0.7)' : '#fbbf24';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        const poleTopY = endPt.y - 22;
        ctx.beginPath();
        ctx.moveTo(endPt.x, endPt.y);
        ctx.lineTo(endPt.x, poleTopY);
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(endPt.x, poleTopY);
        ctx.lineTo(endPt.x + 14, poleTopY + 4.5);
        ctx.lineTo(endPt.x, poleTopY + 9.5);
        ctx.closePath();
        ctx.fillStyle = isPreview ? 'rgba(245, 158, 11, 0.7)' : '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      };

      const drawWaypointBadge = (
        pt: { x: number; y: number },
        letter: string,
        isPreview: boolean,
        isIncompleteFirst: boolean
      ) => {
        ctx.save();
        const ringR = 12 + pulseT * 3.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
        ctx.fillStyle = isPreview
          ? 'rgba(56, 189, 248, 0.14)'
          : isIncompleteFirst
            ? 'rgba(125, 211, 252, 0.22)'
            : 'rgba(14, 165, 233, 0.28)';
        ctx.fill();
        ctx.strokeStyle = isPreview ? 'rgba(125, 211, 252, 0.75)' : '#38bdf8';
        ctx.lineWidth = 2.2;
        if (isIncompleteFirst || isPreview) ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Dark obsidian letter badge (A, B, C, D...)
        ctx.beginPath();
        ctx.arc(pt.x, pt.y - 19, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = isPreview ? 'rgba(15, 23, 42, 0.78)' : 'rgba(12, 18, 32, 0.94)';
        ctx.fill();
        ctx.strokeStyle = isPreview ? 'rgba(125, 211, 252, 0.8)' : '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(letter, pt.x, pt.y - 18.5);
        ctx.restore();
      };

      // A. Draw Multi-Point Patrol Route (live draft if placing patrol, else committed patrolRallyPoints >= 2)
      const activePatrolPts: Vector2D[] =
        isPlacing && this.rallyPlacementMode === 'patrol' && this.patrolDraftPoints.length > 0
          ? this.patrolDraftPoints
          : b.patrolRallyPoints && b.patrolRallyPoints.length >= 2
            ? b.patrolRallyPoints
            : [];

      if (activePatrolPts.length > 0) {
        const screenPts = activePatrolPts.map((wp) => tr.worldToScreen(wp.x, wp.y, 6));

        // Subtle approach connector from building to Point A (not part of the patrol loop)
        if (screenPts[0]?.visible) {
          drawAnimatedVector(
            startPt,
            screenPts[0],
            'rgba(125, 211, 252, 0.42)',
            'rgba(186, 230, 253, 0.55)',
            1.7,
            [4, 6]
          );
        }

        // Bold patrol segments A -> B -> C -> D
        for (let i = 0; i < screenPts.length - 1; i++) {
          const p0 = screenPts[i];
          const p1 = screenPts[i + 1];
          if (p0.visible && p1.visible) {
            drawAnimatedVector(p0, p1, 'rgba(56, 189, 248, 0.94)', '#e0f2fe', 2.7, [8, 6]);
          }
        }

        // Loop closure segment Last -> A when >= 2 points (shows continuous circuit)
        if (screenPts.length >= 2) {
          const pLast = screenPts[screenPts.length - 1];
          const pFirst = screenPts[0];
          if (pLast.visible && pFirst.visible) {
            drawAnimatedVector(
              pLast,
              pFirst,
              'rgba(56, 189, 248, 0.62)',
              'rgba(224, 242, 254, 0.85)',
              2.0,
              [5, 6]
            );
          }
        }

        // Waypoint rings + A, B, C, D... badges
        for (let i = 0; i < screenPts.length; i++) {
          const sp = screenPts[i];
          if (!sp.visible) continue;
          const letter = String.fromCharCode(65 + i);
          drawWaypointBadge(sp, letter, false, screenPts.length === 1);
        }
      } else if (b.rallyPoint && !(isPlacing && this.rallyPlacementMode === 'patrol')) {
        // B. Draw Classic Single Rally Point (amber/gold)
        drawClassicRallyFlag(b.rallyPoint.x, b.rallyPoint.y, false);
      }

      // C. Live cursor preview while actively placing on PC (skip if cursor sits on top of last placed point, e.g. right after click/touch tap)
      if (isPlacing && this.mouseX > 0 && this.mouseY > 0) {
        const hoverWorld = this.screenToWorld(this.mouseX, this.mouseY);
        if (this.rallyPlacementMode === 'patrol') {
          if (this.patrolDraftPoints.length < 8) {
            const hoverPt = tr.worldToScreen(hoverWorld.x, hoverWorld.y, 6);
            if (hoverPt.visible) {
              const anchorPt =
                this.patrolDraftPoints.length > 0
                  ? tr.worldToScreen(
                      this.patrolDraftPoints[this.patrolDraftPoints.length - 1].x,
                      this.patrolDraftPoints[this.patrolDraftPoints.length - 1].y,
                      6
                    )
                  : startPt;
              const distFromLast =
                this.patrolDraftPoints.length > 0 && anchorPt.visible
                  ? Math.hypot(hoverPt.x - anchorPt.x, hoverPt.y - anchorPt.y)
                  : Infinity;
              if (distFromLast > 28) {
                if (anchorPt.visible) {
                  drawAnimatedVector(
                    anchorPt,
                    hoverPt,
                    'rgba(56, 189, 248, 0.55)',
                    'rgba(186, 230, 253, 0.7)',
                    2.0,
                    [6, 5]
                  );
                }
                const nextLetter = String.fromCharCode(65 + this.patrolDraftPoints.length);
                drawWaypointBadge(hoverPt, nextLetter, true, false);
              }
            }
          }
        } else {
          drawClassicRallyFlag(hoverWorld.x, hoverWorld.y, true);
        }
      }
    }

    // 1. Projected Health Bars for Buildings (when damaged, selected, forging Titan, or Support/Harvester status)
    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      const isSelected = this.selectedBuilding?.id === b.id;
      const isDamaged = b.hp < b.maxHp;
      const showSupportBar = b.type === 'support_bastion' && (isSelected || (b.linkedBuildingIds?.length || 0) > 0);
      const showHarvesterBuffer =
        b.type === 'harvester' && this.hasActiveStorageDepot(b.team) && (b.localFood || 0) >= 1 && isSelected;
      if (!isSelected && !isDamaged && !b.isProducingTitan && !b.isConstructing && !showSupportBar && !showHarvesterBuffer) continue;

      const sp = tr.worldToScreen(b.worldX, b.worldY, b.type === 'titan_chamber' ? 68 : 42);
      if (!sp.visible || sp.x < -80 || sp.x > cw + 80 || sp.y < -40 || sp.y > ch + 40) continue;

      const barW = b.tileWidth > 1 ? 66 : 46;
      const barH = 5;
      const bx = sp.x - barW * 0.5;
      const by = sp.y - 10;

      ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const ratio = Math.max(0, Math.min(1, b.hp / Math.max(1, b.maxHp)));
      ctx.fillStyle = ratio > 0.5 ? '#22c55e' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(bx, by, barW * ratio, barH);

      if (b.isConstructing) {
        const prog = Math.max(0, Math.min(1, b.constructionProgress ?? 0));
        ctx.fillStyle = 'rgba(10, 8, 7, 0.88)';
        ctx.fillRect(bx - 1, by + barH + 3, barW + 2, 5);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(bx, by + barH + 4, barW * prog, 3);
      } else if (b.isProducingTitan && b.titanProductionDuration) {
        const prog = Math.max(
          0,
          Math.min(1, 1 - (b.titanProductionTimer || 0) / b.titanProductionDuration)
        );
        ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
        ctx.fillRect(bx - 1, by + barH + 3, barW + 2, 4);
        ctx.fillStyle = this.queenType === 'fire' ? '#f97316' : '#818cf8';
        ctx.fillRect(bx, by + barH + 4, barW * prog, 2);
      } else if (showSupportBar) {
        const cap = Math.max(1, calculateSupportInternalFoodCap(b));
        const fuelRatio = Math.max(0, Math.min(1, (b.internalFood || 0) / cap));
        ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
        ctx.fillRect(bx - 1, by + barH + 3, barW + 2, 4);
        ctx.fillStyle = fuelRatio > 0.15 ? '#22d3ee' : '#f43f5e';
        ctx.fillRect(bx, by + barH + 4, barW * fuelRatio, 2);
      } else if (showHarvesterBuffer) {
        const cap = Math.max(1, b.localFoodCapacity || HARVESTER_LOCAL_FOOD_CAP);
        const bufRatio = Math.max(0, Math.min(1, (b.localFood || 0) / cap));
        ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
        ctx.fillRect(bx - 1, by + barH + 3, barW + 2, 4);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(bx, by + barH + 4, barW * bufRatio, 2);
      }
    }

    // 2. Projected Health Bars for Ants (when selected or damaged)
    for (const ant of this.ants) {
      if (ant.hp <= 0) continue;
      const isDamaged = ant.hp < ant.maxHp;
      if (!ant.selected && !isDamaged) continue;

      const isPlayerUnit = this.gameMode === 'waves' || !ant.team || ant.team === this.playerTeam;
      if (!isPlayerUnit && this.isFogOfWarEnabled && !this.fogManager.isPositionInActiveVision(ant.x, ant.y)) {
        continue;
      }

      const hOffset = ant.caste === 'queen' ? 38 : ant.caste === 'titan' ? 34 : 20;
      const sp = tr.worldToScreen(ant.x, ant.y, hOffset);
      if (!sp.visible || sp.x < -50 || sp.x > cw + 50 || sp.y < -30 || sp.y > ch + 30) continue;

      const barW = ant.caste === 'queen' ? 48 : ant.caste === 'titan' ? 40 : 26;
      const barH = ant.caste === 'queen' ? 5 : 3.5;
      const bx = sp.x - barW * 0.5;
      const by = sp.y - 8;

      ctx.fillStyle = 'rgba(10, 8, 7, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const ratio = Math.max(0, Math.min(1, ant.hp / Math.max(1, ant.maxHp)));
      ctx.fillStyle = ant.caste === 'queen' ? '#fbbf24' : ratio > 0.5 ? '#34d399' : ratio > 0.25 ? '#f59e0b' : '#f43f5e';
      ctx.fillRect(bx, by, barW * ratio, barH);

      if (ant.caste === 'queen' && ant.maxEnergy) {
        const eRatio = Math.max(0, Math.min(1, (ant.energy || 0) / ant.maxEnergy));
        ctx.fillStyle = 'rgba(10, 8, 7, 0.8)';
        ctx.fillRect(bx - 1, by + barH + 2, barW + 2, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx, by + barH + 2.5, barW * eRatio, 2);
      }
    }

    // 3. Projected Health Bars for Visible Enemies
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (this.isFogOfWarEnabled && enemy.fogTarget && !enemy.fogTarget.isVisible) continue;
      const isBoss =
        enemy.type === 'beetle_boss' || enemy.type === 'mantis_boss' || enemy.type === 'termite_queen';
      if (!isBoss && enemy.hp >= enemy.maxHp) continue;

      const sp = tr.worldToScreen(enemy.x, enemy.y, isBoss ? 44 : 22);
      if (!sp.visible || sp.x < -60 || sp.x > cw + 60 || sp.y < -30 || sp.y > ch + 30) continue;

      const barW = isBoss ? 56 : 28;
      const barH = isBoss ? 5 : 3.5;
      const bx = sp.x - barW * 0.5;
      const by = sp.y - 8;
      ctx.fillStyle = 'rgba(10, 8, 7, 0.88)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      const ratio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(bx, by, barW * ratio, barH);
    }

    // 4. Projected Tactical Waypoint Lines for Selected Units
    for (const ant of this.ants) {
      if (!ant.selected || ant.hp <= 0) continue;
      const points: Array<{ x: number; y: number; color: string }> = [];
      if (ant.targetPos) {
        const c =
          ant.commandMode === 'attack_move'
            ? '#f43f5e'
            : ant.commandMode === 'patrol'
              ? '#38bdf8'
              : ant.commandMode === 'build'
                ? '#f59e0b'
                : '#34d399';
        points.push({ x: ant.targetPos.x, y: ant.targetPos.y, color: c });
      }
      if (ant.orderQueue && ant.orderQueue.length > 0) {
        for (const o of ant.orderQueue) {
          if (o.targetPos) {
            points.push({
              x: o.targetPos.x,
              y: o.targetPos.y,
              color: o.type === 'attack_move' || o.type === 'attack' ? '#fb7185' : '#38bdf8',
            });
          }
        }
      }
      if (points.length === 0) continue;

      let prev = tr.worldToScreen(ant.x, ant.y, 4);
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.75;
      for (const wp of points) {
        const next = tr.worldToScreen(wp.x, wp.y, 4);
        if (prev.visible && next.visible) {
          ctx.strokeStyle = wp.color;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(next.x, next.y);
          ctx.stroke();

          ctx.fillStyle = wp.color;
          ctx.beginPath();
          ctx.arc(next.x, next.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        prev = next;
      }
      ctx.setLineDash([]);
    }

    // 5. Build Placement Tag over 3D Ghost
    if (buildPreview) {
      const cfg = BUILDING_CONFIGS[buildPreview.type];
      const cx = (buildPreview.col + buildPreview.tileWidth * 0.5) * TILE_SIZE;
      const cy = (buildPreview.row + buildPreview.tileHeight * 0.5) * TILE_SIZE;
      const sp = tr.worldToScreen(cx, cy, 36);
      if (sp.visible && cfg) {
        const label = buildPreview.canBuild ? `${cfg.name} · OK` : `${cfg.name} · Bloqué`;
        ctx.font = 'bold 11px monospace';
        const tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(12, 9, 7, 0.9)';
        ctx.fillRect(sp.x - tw * 0.5, sp.y - 16, tw, 20);
        ctx.strokeStyle = buildPreview.canBuild ? '#34d399' : '#f43f5e';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(sp.x - tw * 0.5, sp.y - 16, tw, 20);
        ctx.fillStyle = buildPreview.canBuild ? '#a7f3d0' : '#fecdd3';
        ctx.textAlign = 'center';
        ctx.fillText(label, sp.x, sp.y - 2);
      }
    }

    // 5.5. Break Wall Mode Tile Hover Highlight
    if (this.commandCursor === 'break_wall') {
      const hoverWorld = this.screenToWorld(this.mouseX, this.mouseY);
      const hoverTile = this.getTileAtWorld(hoverWorld.x, hoverWorld.y);
      if (hoverTile && hoverTile.blocked && hoverTile.maxHp < 9999) {
        const c1 = tr.worldToScreen(hoverTile.x, hoverTile.y, 18);
        const c2 = tr.worldToScreen(hoverTile.x + TILE_SIZE, hoverTile.y, 18);
        const c3 = tr.worldToScreen(hoverTile.x + TILE_SIZE, hoverTile.y + TILE_SIZE, 18);
        const c4 = tr.worldToScreen(hoverTile.x, hoverTile.y + TILE_SIZE, 18);
        if (c1.visible && c2.visible && c3.visible && c4.visible) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(c1.x, c1.y);
          ctx.lineTo(c2.x, c2.y);
          ctx.lineTo(c3.x, c3.y);
          ctx.lineTo(c4.x, c4.y);
          ctx.closePath();
          ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
          ctx.fill();
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 6. Crisp Hover Ring & Live Screen-Space Box Selection Marquee with Preview Highlights
    const isDraggingBox =
      this.isMouseDownLeft &&
      this.boxSelectStart &&
      Math.hypot(this.mouseX - this.boxSelectStart.screenX, this.mouseY - this.boxSelectStart.screenY) > 6;

    if (!isDraggingBox) {
      if (this.hoveredAntId) {
        const hoveredAnt = this.ants.find((a) => a.id === this.hoveredAntId && a.hp > 0);
        if (hoveredAnt) {
          const sp = tr.worldToScreen(hoveredAnt.x, hoveredAnt.y, 2);
          if (sp.visible) {
            const rx = Math.max(15, hoveredAnt.radius * this.cameraZoom * 1.15);
            const ry = rx * 0.68;
            ctx.save();
            ctx.strokeStyle = hoveredAnt.selected ? 'rgba(254, 240, 138, 0.95)' : 'rgba(251, 191, 36, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (this.hoveredBuildingId) {
        const hoveredBld = this.buildings.find((b) => b.id === this.hoveredBuildingId && b.hp > 0);
        if (hoveredBld && this.selectedBuilding?.id !== hoveredBld.id) {
          const sp = tr.worldToScreen(hoveredBld.worldX, hoveredBld.worldY, 4);
          if (sp.visible) {
            const rx = Math.max(24, hoveredBld.tileWidth * 28 * this.cameraZoom);
            const ry = rx * 0.68;
            ctx.save();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    if (isDraggingBox && this.boxSelectStart) {
      const sx0 = this.boxSelectStart.screenX;
      const sy0 = this.boxSelectStart.screenY;
      const minX = Math.min(sx0, this.mouseX);
      const minY = Math.min(sy0, this.mouseY);
      const w = Math.abs(this.mouseX - sx0);
      const h = Math.abs(this.mouseY - sy0);

      // Live preview rings around every unit currently inside the marquee box
      const previewHits = getUnitsInScreenBox(
        this.ants,
        sx0,
        sy0,
        this.mouseX,
        this.mouseY,
        this.cameraZoom,
        (wx, wy, heightY) => tr.worldToScreen(wx, wy, heightY),
        (ant) => this.isPlayerOwnedAnt(ant)
      );

      for (const ant of previewHits) {
        const sp = tr.worldToScreen(ant.x, ant.y, 2);
        if (!sp.visible) continue;
        const rx = Math.max(15, ant.radius * this.cameraZoom * 1.15);
        const ry = rx * 0.68;
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Forged emerald marquee box
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fillRect(minX, minY, w, h);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.75;
      ctx.strokeRect(minX, minY, w, h);

      // Live selected-count badge on corner of marquee box
      if (previewHits.length > 0) {
        const label = `${previewHits.length} ${previewHits.length > 1 ? 'unités' : 'unité'}`;
        ctx.font = 'bold 11px monospace';
        const tw = ctx.measureText(label).width + 12;
        const bx = minX + w - tw;
        const by = minY + h + 4;
        ctx.fillStyle = 'rgba(10, 8, 6, 0.9)';
        ctx.fillRect(bx, by, tw, 18);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, tw, 18);
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'center';
        ctx.fillText(label, bx + tw * 0.5, by + 13);
      }
    }

    ctx.restore();
  }

  private renderCTFFlag(ctx: CanvasRenderingContext2D) {
    const { flagPos, flagCarrierId, flagCarrierTeam } = this.ctfState;

    ctx.save();
    ctx.translate(flagPos.x, flagPos.y);

    if (!flagCarrierId) {
      // Flag on ground in center zone: pulsating aura and golden relic banner
      const pulse = 1 + Math.sin(Date.now() / 200) * 0.15;

      // Outer golden beacon ring
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 28 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
      ctx.fill();

      // Flag pole
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -32);
      ctx.stroke();

      // Golden Silk Banner
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(24, -24);
      ctx.lineTo(0, -16);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Relic crown emblem
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('👑 RELIQUE SACRÉE', 0, -40);
    } else {
      // Flag being carried: glowing vertical shaft
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, -42);
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, -42);
      ctx.lineTo(18, -36);
      ctx.lineTo(0, -30);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`🚩 PORTEUR (${flagCarrierTeam?.toUpperCase()})`, 0, -48);
    }

    ctx.restore();

    // Delivery beacon: combat unit must bring flag to their team's Queen
    if (flagCarrierId && flagCarrierTeam) {
      const teamQueen = this.ants.find((a) => a.caste === 'queen' && a.team === flagCarrierTeam && a.hp > 0);
      if (teamQueen) {
        ctx.save();
        const pulse = 1 + Math.sin(Date.now() / 150) * 0.12;
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(teamQueen.x, teamQueen.y, 75 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('👑 APPORTEZ LE DRAPEAU À LA REINE !', teamQueen.x, teamQueen.y - 82);
        ctx.restore();
      }
    }
  }

  private renderTiles(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    this.gfx.renderTiles(ctx, this.mapTiles, (c, r) => this.getTile(c, r), state);
  }

  private renderResources(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    this.gfx.renderResources(ctx, this.resources, state);
  }

  private renderBuildings(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    this.gfx.renderBuildings(ctx, this.buildings, state);
  }

  private renderBuildGhost(ctx: CanvasRenderingContext2D) {
    if (!this.buildMode) return;
    const config = BUILDING_CONFIGS[this.buildMode];
    if (!config) return;

    const worldPos = this.screenToWorld(this.mouseX, this.mouseY);
    const tile = this.getTileAtWorld(worldPos.x, worldPos.y);
    if (!tile) return;

    const col = tile.col;
    const row = tile.row;

    const check = canPlaceBuildingOnGrid(
      this.buildMode,
      col,
      row,
      this.colonyResources,
      (c, r) => this.getTile(c, r),
      this.buildings,
      {
        existingStorageCount: this.getPlayerStorageDepotCount(true),
        existingHarvesterCount: this.getPlayerHarvesterCount(true),
      }
    );

    const isValid = check.canPlace;
    const { tileWidth, tileHeight } = config;

    ctx.save();

    for (let r = 0; r < tileHeight; r++) {
      for (let c = 0; c < tileWidth; c++) {
        const tx = (col + c) * TILE_SIZE;
        const ty = (row + r) * TILE_SIZE;

        ctx.fillStyle = isValid ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.35)';
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.strokeStyle = isValid ? '#22c55e' : '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx, ty, TILE_SIZE, TILE_SIZE);
      }
    }

    // Footprint center
    const centerX = (col + tileWidth / 2) * TILE_SIZE;
    const centerY = (row + tileHeight / 2) * TILE_SIZE;

    ctx.strokeStyle = isValid ? '#22c55e' : '#ef4444';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, config.radius, 0, Math.PI * 2);
    ctx.stroke();

    // If Mucus Spreader: visualize 3-block radius circle
    if (this.buildMode === 'mucus_spreader') {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, 3.2 * TILE_SIZE, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(192, 132, 252, 0.1)';
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Renders queued Queen construction blueprints & dashed construction paths
   */
  private renderPendingBuilds(ctx: CanvasRenderingContext2D) {
    const queen = this.getPlayerQueen();
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 180);

    ctx.save();
    let prevX = queen ? queen.x : null;
    let prevY = queen ? queen.y : null;

    for (let i = 0; i < this.pendingBuilds.length; i++) {
      const pb = this.pendingBuilds[i];
      const cfg = BUILDING_CONFIGS[pb.type];
      const bx = pb.col * TILE_SIZE;
      const by = pb.row * TILE_SIZE;
      const bw = pb.tileWidth * TILE_SIZE;
      const bh = pb.tileHeight * TILE_SIZE;

      // Dashed path from Queen (or previous blueprint) to site
      if (prevX !== null && prevY !== null) {
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(pb.worldX, pb.worldY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      prevX = pb.worldX;
      prevY = pb.worldY;

      // Holographic footprint tiles
      ctx.fillStyle = `rgba(245, 158, 11, ${0.18 + pulse * 0.12})`;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      ctx.setLineDash([]);

      // Blueprint center marker + label
      ctx.beginPath();
      ctx.arc(pb.worldX, pb.worldY, (cfg?.radius || 22) * (0.88 + pulse * 0.08), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg?.name || pb.type, pb.worldX, pb.worldY - 6);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '9px monospace';
      ctx.fillText(`Reine en route #${i + 1}`, pb.worldX, pb.worldY + 7);
    }

    ctx.restore();
  }

  private renderBeacons(ctx: CanvasRenderingContext2D) {
    for (const b of this.beacons) {
      ctx.save();
      const color = b.type === 'attack' ? '#ef4444' : b.type === 'gather' ? '#10b981' : '#38bdf8';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0, b.life);

      const r = (1 - b.life) * 34 + 4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Inner StarCraft directional pulse ring
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(2, r * 0.45), 0, Math.PI * 2);
      ctx.stroke();

      if (b.type === 'attack') {
        const s = 6;
        ctx.beginPath();
        ctx.moveTo(b.x - s, b.y);
        ctx.lineTo(b.x + s, b.y);
        ctx.moveTo(b.x, b.y - s);
        ctx.lineTo(b.x, b.y + s);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  /**
   * Renders visual waypoint trails, Hold shields, Patrol loops, and markers for selected ants
   */
  private renderWaypoints(ctx: CanvasRenderingContext2D) {
    const selectedAnts = this.ants.filter((a) => a.selected && a.hp > 0);
    if (selectedAnts.length === 0) return;

    for (const ant of selectedAnts) {
      // Hold Position amber tactical ring around unit
      if (ant.commandMode === 'hold') {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(ant.x, ant.y, ant.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const queue = ant.orderQueue || [];
      const hasCurrent = Boolean(ant.targetPos || ant.targetTileKey || ant.targetEntityId);
      if (!hasCurrent && queue.length === 0) continue;

      ctx.save();

      // Collect ordered sequence of waypoints for this ant
      const waypoints: Array<{ x: number; y: number; type: string; label: string }> = [];

      // Current active target
      if (ant.targetTileKey) {
        const [tc, tr] = ant.targetTileKey.split(',').map(Number);
        const tile = this.getTile(tc, tr);
        if (tile) {
          waypoints.push({ x: tile.x + TILE_SIZE / 2, y: tile.y + TILE_SIZE / 2, type: 'dig', label: '1' });
        }
      } else if (ant.targetEntityId) {
        const enemy = this.enemies.find((e) => e.id === ant.targetEntityId);
        const res = this.resources.find((r) => r.id === ant.targetEntityId);
        if (enemy) {
          waypoints.push({ x: enemy.x, y: enemy.y, type: 'attack', label: '1' });
        } else if (res) {
          waypoints.push({ x: res.x, y: res.y, type: 'gather', label: '1' });
        }
      } else if (ant.targetPos) {
        const wpType =
          ant.commandMode === 'attack_move'
            ? 'attack'
            : ant.commandMode === 'patrol'
              ? 'gather'
              : ant.commandMode === 'build'
                ? 'dig'
                : 'move';
        waypoints.push({ x: ant.targetPos.x, y: ant.targetPos.y, type: wpType, label: '1' });
      }

      // Queued orders
      queue.forEach((order) => {
        const stepNum = (waypoints.length + 1).toString();
        if (order.targetTileKey) {
          const [tc, tr] = order.targetTileKey.split(',').map(Number);
          const tile = this.getTile(tc, tr);
          if (tile) {
            waypoints.push({ x: tile.x + TILE_SIZE / 2, y: tile.y + TILE_SIZE / 2, type: order.type, label: stepNum });
          }
        } else if (order.targetEntityId) {
          const enemy = this.enemies.find((e) => e.id === order.targetEntityId);
          const res = this.resources.find((r) => r.id === order.targetEntityId);
          if (enemy) {
            waypoints.push({ x: enemy.x, y: enemy.y, type: order.type, label: stepNum });
          } else if (res) {
            waypoints.push({ x: res.x, y: res.y, type: order.type, label: stepNum });
          } else if (order.targetPos) {
            waypoints.push({ x: order.targetPos.x, y: order.targetPos.y, type: order.type, label: stepNum });
          }
        } else if (order.targetPos) {
          waypoints.push({ x: order.targetPos.x, y: order.targetPos.y, type: order.type, label: stepNum });
        }
      });

      if (waypoints.length === 0) {
        ctx.restore();
        continue;
      }

      // Draw dashed paths between consecutive waypoints starting from ant position
      let prevX = ant.x;
      let prevY = ant.y;

      for (let i = 0; i < waypoints.length; i++) {
        const wp = waypoints[i];
        const isQueued = i > 0;

        let strokeColor = '#10b981'; // Green move
        if (wp.type === 'attack') strokeColor = '#ef4444'; // Red attack
        else if (wp.type === 'dig') strokeColor = '#f59e0b'; // Amber dig
        else if (wp.type === 'gather') strokeColor = '#06b6d4'; // Cyan gather

        // Dashed line
        ctx.beginPath();
        ctx.setLineDash(isQueued ? [6, 4] : [4, 4]);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isQueued ? 2 / this.cameraZoom : 2.5 / this.cameraZoom;
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(wp.x, wp.y);
        ctx.stroke();

        // Marker at waypoint
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 6 / this.cameraZoom, 0, Math.PI * 2);
        ctx.fillStyle = strokeColor;
        ctx.fill();
        ctx.lineWidth = 1.5 / this.cameraZoom;
        ctx.strokeStyle = '#000000';
        ctx.stroke();

        // Step number badge if multiple waypoints
        if (waypoints.length > 1) {
          ctx.font = `bold ${Math.round(10 / this.cameraZoom)}px monospace`;
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(wp.label, wp.x, wp.y - 12 / this.cameraZoom);
        }

        prevX = wp.x;
        prevY = wp.y;
      }

      ctx.restore();
    }
  }

  private renderAnts(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    this.gfx.renderAnts(ctx, this.ants, state);
  }

  /**
   * Computes a 360-degree circular field of vision polygon around an entity,
   * where rays stop at the first solid block/wall encountered.
   */
  public getVisionPolygon(
    originX: number,
    originY: number,
    maxRadius: number,
    rayCount: number = 64
  ): Array<{ x: number; y: number }> {
    const points: Array<{ x: number; y: number }> = [];
    const stepSize = 14; // Fast ray step (4.3x finer than 60px tile grid)

    for (let i = 0; i < rayCount; i++) {
      const angle = (i * 2 * Math.PI) / rayCount;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      let hitX = originX + cosA * maxRadius;
      let hitY = originY + sinA * maxRadius;

      // Cast ray outwards from originX, originY up to maxRadius
      for (let dist = stepSize; dist <= maxRadius; dist += stepSize) {
        const checkX = originX + cosA * dist;
        const checkY = originY + sinA * dist;

        const tile = this.getTileAtWorld(checkX, checkY);
        if (!tile || tile.blocked) {
          // Reveal the front face of the first bordering wall without penetrating behind it
          const revealDist = Math.min(maxRadius, dist + 20);
          hitX = originX + cosA * revealDist;
          hitY = originY + sinA * revealDist;
          break;
        }
      }

      points.push({ x: hitX, y: hitY });
    }

    return points;
  }

  /**
   * Retrieves all active vision sources belonging to the player's colony.
   * Queen, friendly ants, and friendly buildings project fields of vision.
   */
  public getPlayerVisionSources(): Array<{ x: number; y: number; radius: number }> {
    const sources: Array<{ x: number; y: number; radius: number }> = [];

    // 1. Friendly ants & Queen
    for (const ant of this.ants) {
      if (ant.hp <= 0) continue;
      if (ant.team && ant.team !== this.playerTeam) continue;

      let radius = 240;
      if (ant.caste === 'queen') radius = 300;
      else if (ant.caste === 'worker') radius = 240;
      else if (ant.caste === 'soldier') radius = 280;
      else if (ant.caste === 'spitter') radius = 300;
      else if (ant.caste === 'titan') radius = 340;
      else if (ant.caste === 'temp_guard') radius = 260;

      sources.push({ x: ant.x, y: ant.y, radius });
    }

    // 2. Friendly buildings
    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      if (b.team && b.team !== this.playerTeam) continue;

      let radius = 240;
      if (b.type === 'turret') radius = 320;
      else if (b.type === 'defense_nest') radius = 280;
      else if (b.type === 'support_bastion') radius = 260;

      sources.push({ x: b.worldX, y: b.worldY, radius });
    }

    return sources;
  }

  /**
   * Checks if there is an unobstructed line of sight between two points,
   * testing whether any intermediate cavern wall/obstacle blocks sight.
   * A solid wall at the destination tile itself stays visible (its face can be seen),
   * while anything behind that wall is strictly occluded.
   */
  public hasVisionLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 12) return true;

    const destCol = Math.floor(x2 / TILE_SIZE);
    const destRow = Math.floor(y2 / TILE_SIZE);
    const stepSize = 12;
    const steps = Math.floor(dist / stepSize);
    const cosA = dx / dist;
    const sinA = dy / dist;

    // Check intermediate points (exclude the destination tile itself so visible wall faces reveal cleanly)
    for (let i = 1; i < steps; i++) {
      const checkX = x1 + cosA * (i * stepSize);
      const checkY = y1 + sinA * (i * stepSize);
      const col = Math.floor(checkX / TILE_SIZE);
      const row = Math.floor(checkY / TILE_SIZE);
      if (col === destCol && row === destRow) {
        break;
      }
      const tile = this.getTile(col, row);
      if (!tile || tile.blocked) {
        return false;
      }
    }

    return true;
  }

  /**
   * Tests whether a specific world coordinate is currently revealed within the player's active field of vision.
   */
  public isPositionRevealedToPlayer(worldX: number, worldY: number): boolean {
    if (!this.fogManager || !this.fogManager.isEnabled) return true;
    return this.fogManager.isPositionInActiveVision(worldX, worldY);
  }

  /**
   * Renders the classic RTS 3-state Fog of War (brouillard de guerre):
   * 1. Terra Incognita (Unexplored): 100% black pitch darkness (#000000)
   * 2. In Shadow (Explored): 58% dark static shadow veil (terrain and static elements visible)
   * 3. Active Vision: 0% opacity (full vibrant lighting and all dynamic units visible)
   */
  public renderFogOfWar(ctx: CanvasRenderingContext2D) {
    if (!this.fogManager || !this.fogManager.isEnabled) return;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.fogManager.renderViewportFog(
      ctx,
      this.canvas.width,
      this.canvas.height,
      this.viewWidth,
      this.viewHeight,
      this.cameraX,
      this.cameraY,
      this.cameraZoom,
      dpr,
      this.cameraShake,
      (ox, oy, r, rays) => this.getVisionPolygon(ox, oy, r, rays)
    );
  }

  private renderEnemies(ctx: CanvasRenderingContext2D, state: RenderContextState) {
    for (const enemy of this.enemies) {
      // Dynamic Entity Culling via FogTarget component (Renderer.enabled = false if not in active vision)
      if (this.fogManager && this.fogManager.isEnabled) {
        if (!enemy.fogTarget) {
          enemy.fogTarget = new DynamicFogTarget(enemy.x, enemy.y);
        }
        enemy.fogTarget.setPosition(enemy.x, enemy.y);
        if (!enemy.fogTarget.updateFogVisibility(this.fogManager)) {
          continue; // CULLED: Invisible in unexplored (Terra Incognita) or static shadow fog
        }
      }
      // 1. Render Field of Vision (Champ de Vision: 360° circle stopping at blocks)
      const visionR = enemy.visionRange || 240;
      const hasSpottedBuilding = Boolean(enemy.targetBuildingId);

      const visionPoly = this.getVisionPolygon(enemy.x, enemy.y, visionR, 64);
      if (visionPoly.length > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(visionPoly[0].x, visionPoly[0].y);
        for (let i = 1; i < visionPoly.length; i++) {
          ctx.lineTo(visionPoly[i].x, visionPoly[i].y);
        }
        ctx.closePath();

        // Atmospheric fill: red alert when targeting a building, subtle amber pulse otherwise
        ctx.fillStyle = hasSpottedBuilding
          ? 'rgba(239, 68, 68, 0.09)'
          : 'rgba(245, 158, 11, 0.035)';
        ctx.fill();

        // Perimeter line stopping at blocks
        ctx.strokeStyle = hasSpottedBuilding
          ? 'rgba(239, 68, 68, 0.45)'
          : 'rgba(245, 158, 11, 0.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Threat line towards targeted building
      if (hasSpottedBuilding) {
        const b = this.buildings.find((bld) => bld.id === enemy.targetBuildingId);
        if (b) {
          ctx.save();
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(enemy.x, enemy.y);
          ctx.lineTo(b.worldX, b.worldY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // 2. Sculpted Anatomically Distinct Predator Body
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      this.gfx.renderEnemyBody(ctx, enemy, state.time);
      ctx.restore();

      // 3. Crisp Health Bar with Dark Backing Frame
      const hpPercent = Math.max(0, enemy.hp / enemy.maxHp);
      const isBoss =
        enemy.type === 'beetle_boss' || enemy.type === 'mantis_boss' || enemy.type === 'termite_queen';
      const barW = Math.max(isBoss ? 48 : 28, enemy.radius * 2.1);
      const barH = isBoss ? 5 : 4;
      const barY = enemy.y - enemy.radius - 11;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(enemy.x - barW / 2 - 1, barY - 1, barW + 2, barH + 2);
      ctx.fillStyle = isBoss ? '#f97316' : '#ef4444';
      ctx.fillRect(enemy.x - barW / 2, barY, barW * hpPercent, barH);
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D) {
    this.gfx.renderProjectiles(ctx, this.projectiles);
  }

  private renderParticles(ctx: CanvasRenderingContext2D) {
    this.gfx.renderParticles(ctx, this.particles);
  }
}
