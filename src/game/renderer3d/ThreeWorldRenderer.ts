/**
 * Ant Colony 3D - Three.js Subterranean RTS World Renderer
 *
 * Renders the entire subterranean cavern, InstancedMesh dirt/rock walls,
 * bioluminescent mucus creep, 3-12 part articulated 3D ants/enemies/buildings/resources,
 * projectiles, particles, beacons, build blueprints, CTF flag, and 3D Fog of War.
 * Follows strict software-WebGL (SwiftShader) compliance via `isSoftwareGl` + `afterDraw`.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AntEntity,
  BuildingEntity,
  BuildingType,
  CTFState,
  EnemyEntity,
  GameMode,
  MapTile,
  Particle,
  PendingBuildOrder,
  PheromoneBeacon,
  Projectile,
  QueenType,
  ResourceNode,
} from '../types';
import { FogOfWarManager, FogState } from '../fogOfWar';
import { computeEffectivePixelRatio, ResolutionPreset } from '../settings';

const TILE_SIZE = 60;
import {
  applyRtsCameraTransform,
  CAMERA_PRESET_PITCH,
  CameraViewPreset,
  DEFAULT_RTS_FOV,
  projectWorldToScreen,
  raycastScreenToGround,
  simAngleToThreeYaw,
} from './cameraMath';
import { createProceduralTexturePack, ProceduralTexturePack } from './textures';
import {
  AcidProjectileRig,
  AnimatedAntRig,
  AnimatedBuildingRig,
  AnimatedEnemyRig,
  ColonyModelLibrary,
  QueenLegRig,
  ResourceClusterRig,
  TurretBoltRig,
  ViscousBioLinkRig,
} from './models';
import {
  createQueenAnimPose,
  evaluateClassicQueenPose,
  getNextMoveWingBeatDelay,
  QUEEN_IDLE_FIDGET_DURATIONS,
  QUEEN_MOVE_WING_BEAT_DURATION,
  QueenAnimPose,
  QueenIdleFidgetType,
  QueenLegPose,
  shouldTriggerMoveOrderWingBeat,
} from './queenAnimation';
import {
  createHarvesterAnimPose,
  evaluateHarvesterPose,
  HARVESTER_MUTATION_DURATION,
  HarvesterAnimPose,
  HarvesterVariant,
} from './harvesterAnimation';
import {
  createWorkerAnimPose,
  evaluateWorkerPose,
  WORKER_DEPOSIT_DURATION,
  WORKER_HARVEST_DURATION,
  WorkerAnimPose,
} from './workerAnimation';
import {
  computeTurretIdleSweepYaw,
  createTurretAnimPose,
  evaluateTurretPose,
  TurretAnimPose,
} from './turretAnimation';
import {
  BioLinkAnimPose,
  createBioLinkAnimPose,
  createSupportBastionAnimPose,
  evaluateBioLinkPose,
  evaluateSupportBastionPose,
  SupportBastionAnimPose,
} from './supportBastionAnimation';
import {
  createStorageDepotAnimPose,
  evaluateStorageDepotPose,
  StorageDepotAnimPose,
} from './storageDepotAnimation';
import {
  createSoldierChamberAnimPose,
  evaluateSoldierChamberPose,
  SOLDIER_RESPAWN_DURATION,
  SoldierChamberAnimPose,
} from './soldierChamberAnimation';
import {
  createSoldierAnimPose,
  createSpitterAnimPose,
  createTitanAnimPose,
  evaluateSoldierPose,
  evaluateSpitterPose,
  evaluateTitanPose,
  SOLDIER_STRIKE_DURATION,
  SoldierAnimPose,
  SPITTER_BASE_RECOIL_DURATION,
  SPITTER_HEAVY_RECOIL_DURATION,
  SpitterAnimPose,
  TITAN_SLAM_DURATION,
  TitanAnimPose,
} from './combatUnitAnimation';
import {
  createSpitterDenAnimPose,
  evaluateSpitterDenPose,
  SPITTER_RESPAWN_DURATION,
  SpitterDenAnimPose,
} from './spitterDenAnimation';
import {
  createMucusDiffuserAnimPose,
  evaluateMucusDiffuserPose,
  MucusDiffuserAnimPose,
  createTitanChamberAnimPose,
  evaluateTitanChamberPose,
  TitanChamberAnimPose,
  selectRockVariant,
} from './environmentAssetsAnimation';
import {
  createBasaltBoulderGeometry,
  createSchistBoulderGeometry,
  createSchistVeinsGeometry,
  createNaturalBoulderGeometry,
} from './rockGeometries';
import {
  createDefenseNestAnimPose,
  evaluateDefenseNestPose,
  DefenseNestAnimPose,
  createExplosiveLarvaAnimPose,
  evaluateExplosiveLarvaPose,
  ExplosiveLarvaAnimPose,
} from './defenseNestAndLarvaAnimation';

// Reusable zero-allocation colors for Support Bastion & Viscous Bio-Link active vs dull ("terne") states
const SB_RESIN_ACTIVE_COLOR = new THREE.Color(0xf7b93b);
const SB_RESIN_ACTIVE_EMISSIVE = new THREE.Color(0xd97706);
const SB_RESIN_DRY_COLOR = new THREE.Color(0x57524a);
const SB_RESIN_DRY_EMISSIVE = new THREE.Color(0x1a1816);

const SB_CRYSTAL_ACTIVE_COLOR = new THREE.Color(0xffc83d);
const SB_CRYSTAL_ACTIVE_EMISSIVE = new THREE.Color(0xea7a00);
const SB_CRYSTAL_DRY_COLOR = new THREE.Color(0x6b675f);
const SB_CRYSTAL_DRY_EMISSIVE = new THREE.Color(0x1f1d1a);

const SB_GRILLE_ACTIVE_COLOR = new THREE.Color(0xffd76a);
const SB_GRILLE_ACTIVE_EMISSIVE = new THREE.Color(0xf59e0b);
const SB_GRILLE_DRY_COLOR = new THREE.Color(0x4c4842);
const SB_GRILLE_DRY_EMISSIVE = new THREE.Color(0x181614);

// Reusable zero-allocation theme colors for Harvest Nest Standard / Siphon / Stealth variants
const HN_WIN_BASE_COLOR = new THREE.Color(0xffffff);
const HN_WIN_BASE_EMISSIVE = new THREE.Color(0xffb324);
const HN_POD_BASE_COLOR = new THREE.Color(0xfff3d4);
const HN_POD_BASE_EMISSIVE = new THREE.Color(0xffa61a);
const HN_HEARTH_BASE_COLOR = new THREE.Color(0xffe89e);
const HN_HEARTH_BASE_EMISSIVE = new THREE.Color(0xffa61a);
const HN_ARMOR_BASE_COLOR = new THREE.Color(0xebeef2);
const HN_ARMOR_BASE_EMISSIVE = new THREE.Color(0x161920);
const HN_CLAY_BASE_COLOR = new THREE.Color(0xf2e4cf);

const HN_WIN_SIPHON_COLOR = new THREE.Color(0x6ee7b7);
const HN_WIN_SIPHON_EMISSIVE = new THREE.Color(0x059669);
const HN_POD_SIPHON_COLOR = new THREE.Color(0x86efac);
const HN_POD_SIPHON_EMISSIVE = new THREE.Color(0x16a34a);
const HN_HEARTH_SIPHON_COLOR = new THREE.Color(0x34d399);
const HN_HEARTH_SIPHON_EMISSIVE = new THREE.Color(0x10b981);
const HN_ARMOR_SIPHON_COLOR = new THREE.Color(0xcce8da);
const HN_ARMOR_SIPHON_EMISSIVE = new THREE.Color(0x0a261c);
const HN_CLAY_SIPHON_COLOR = new THREE.Color(0xd2d9c3);

const HN_WIN_STEALTH_COLOR = new THREE.Color(0x38bdf8);
const HN_WIN_STEALTH_EMISSIVE = new THREE.Color(0x0284c7);
const HN_POD_STEALTH_COLOR = new THREE.Color(0x22d3ee);
const HN_POD_STEALTH_EMISSIVE = new THREE.Color(0x0891b2);
const HN_HEARTH_STEALTH_COLOR = new THREE.Color(0x22d3ee);
const HN_HEARTH_STEALTH_EMISSIVE = new THREE.Color(0x06b6d4);
const HN_ARMOR_STEALTH_COLOR = new THREE.Color(0x384254);
const HN_ARMOR_STEALTH_EMISSIVE = new THREE.Color(0x061b29);
const HN_CLAY_STEALTH_COLOR = new THREE.Color(0x4b566b);

const HN_MUTATION_SIPHON_COLOR = new THREE.Color(0x10b981);
const HN_MUTATION_STEALTH_COLOR = new THREE.Color(0x06b6d4);

export interface WorldSyncSnapshot {
  dt: number;
  elapsedTime: number;
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  viewWidth: number;
  viewHeight: number;
  shakeX: number;
  shakeY: number;
  mapCols: number;
  mapRows: number;
  worldWidth: number;
  worldHeight: number;
  mapTiles: MapTile[];
  ants: AntEntity[];
  enemies: EnemyEntity[];
  buildings: BuildingEntity[];
  resources: ResourceNode[];
  projectiles: Projectile[];
  particles: Particle[];
  beacons: PheromoneBeacon[];
  pendingBuilds: PendingBuildOrder[];
  selectedBuildingId: string | null;
  queenType: QueenType;
  gameMode: GameMode;
  playerTeam: 'red' | 'blue' | 'green' | 'purple';
  ctfState?: CTFState;
  isFogOfWarEnabled: boolean;
  fogManager: FogOfWarManager;
  buildPreview?: {
    type: BuildingType;
    col: number;
    row: number;
    tileWidth: number;
    tileHeight: number;
    canBuild: boolean;
  } | null;
}

const MAX_PROJECTILES = 360;
const MAX_PARTICLES = 600;
const MAX_BEACONS = 24;

// Module-scope reusable scratch objects (zero per-frame GC allocation)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function isWebGL2Supported(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export class ThreeWorldRenderer {
  public readonly isSoftwareGl: boolean;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly container: HTMLElement;
  private readonly textures: ProceduralTexturePack;
  private readonly models: ColonyModelLibrary;
  private readonly envTexture: THREE.Texture;

  // Lights
  private readonly keyLight: THREE.DirectionalLight;
  private readonly queenLight: THREE.PointLight;

  // Static / Instanced terrain (shared geometries & materials reused forever — zero VRAM leaks or shader recompiles)
  private floorMesh: THREE.Mesh | null = null;
  private rockWallMeshes: [
    THREE.InstancedMesh | null,
    THREE.InstancedMesh | null,
    THREE.InstancedMesh | null,
  ] = [null, null, null];
  private rockSchistVeinsMesh: THREE.InstancedMesh | null = null;
  private mucusMesh: THREE.InstancedMesh | null = null;
  private rockWallCapacities: [number, number, number] = [0, 0, 0];
  private rockSchistVeinsCapacity = 0;
  private mucusCapacity = 0;
  private readonly rockWallGeos: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry];
  private readonly rockSchistVeinsGeo: THREE.BufferGeometry;
  private readonly rockWallMat: THREE.MeshStandardMaterial;
  private readonly rockSchistVeinsMat: THREE.MeshStandardMaterial;
  private readonly mucusGeo: THREE.CylinderGeometry;
  private readonly mucusMat: THREE.MeshStandardMaterial;
  private outerCliffMesh: THREE.InstancedMesh | null = null;
  private lastTerrainSignature = '';
  private lastMucusSignature = '';

  // World-space XZ Fog of War texture & shared shader uniforms (zero parallax, exact 1:1 tile alignment)
  private fogCanvas: HTMLCanvasElement | null = null;
  private fogCtx: CanvasRenderingContext2D | null = null;
  private fogMaskCanvas: HTMLCanvasElement | null = null;
  private fogMaskCtx: CanvasRenderingContext2D | null = null;
  private fogTexture: THREE.CanvasTexture | null = null;
  private fogVisibleBrush: HTMLCanvasElement | null = null;
  private fogExploredBrush: HTMLCanvasElement | null = null;
  private fogShaderUniforms: {
    uFowMap: { value: THREE.Texture | null };
    uFowWorldSize: { value: THREE.Vector2 };
    uFowEnabled: { value: number };
  };
  private lastFogVersion = -1;
  private fogMapCols = 0;
  private fogMapRows = 0;

  // Dynamic pooled entity maps & reusable per-frame ID sets (zero per-frame Set GC allocations)
  private readonly antRigs = new Map<string, AnimatedAntRig>();
  private readonly enemyRigs = new Map<string, AnimatedEnemyRig>();
  private readonly buildingRigs = new Map<string, AnimatedBuildingRig>();
  private readonly resourceRigs = new Map<string, ResourceClusterRig>();
  private readonly resourceAmountCache = new Map<string, number>();
  private readonly pendingBuildMeshes = new Map<string, THREE.Group>();
  private readonly turretBoltRigs = new Map<string, TurretBoltRig>();
  private readonly acidProjRigs = new Map<string, AcidProjectileRig>();
  private readonly bioLinkRigs = new Map<string, ViscousBioLinkRig>();
  private readonly activeAntIds = new Set<string>();
  private readonly activeEnemyIds = new Set<string>();
  private readonly activeBuildingIds = new Set<string>();
  private readonly activeResourceIds = new Set<string>();
  private readonly activePendingIds = new Set<string>();
  private readonly activeTurretBoltIds = new Set<string>();
  private readonly activeAcidProjIds = new Set<string>();
  private readonly activeBioLinkKeys = new Set<string>();
  private readonly supportLinkByTarget = new Map<
    string,
    { bastion: BuildingEntity; isActive: boolean; absorbStartTime: number }
  >();
  private readonly buildingById = new Map<string, BuildingEntity>();
  private readonly queenPose: QueenAnimPose = createQueenAnimPose();
  private readonly harvesterPose: HarvesterAnimPose = createHarvesterAnimPose();
  private readonly workerPose: WorkerAnimPose = createWorkerAnimPose();
  private readonly turretPose: TurretAnimPose = createTurretAnimPose();
  private readonly supportBastionPose: SupportBastionAnimPose = createSupportBastionAnimPose();
  private readonly bioLinkPose: BioLinkAnimPose = createBioLinkAnimPose();
  private readonly storageDepotPose: StorageDepotAnimPose = createStorageDepotAnimPose();
  private readonly soldierChamberPose: SoldierChamberAnimPose = createSoldierChamberAnimPose();
  private readonly soldierPose: SoldierAnimPose = createSoldierAnimPose();
  private readonly titanPose: TitanAnimPose = createTitanAnimPose();
  private readonly spitterPose: SpitterAnimPose = createSpitterAnimPose();
  private readonly spitterDenPose: SpitterDenAnimPose = createSpitterDenAnimPose();
  private readonly mucusDiffuserPose: MucusDiffuserAnimPose = createMucusDiffuserAnimPose();
  private readonly titanChamberPose: TitanChamberAnimPose = createTitanChamberAnimPose();
  private readonly defenseNestPose: DefenseNestAnimPose = createDefenseNestAnimPose();
  private readonly explosiveLarvaPose: ExplosiveLarvaAnimPose = createExplosiveLarvaAnimPose();
  private lastAntSyncTime = 0;

  // Instanced VFX pools
  private readonly projectileMesh: THREE.InstancedMesh;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly beaconMesh: THREE.InstancedMesh;

  // Build preview 3D ghost
  private readonly buildGhostGroup: THREE.Group;
  private readonly buildGhostBox: THREE.Mesh;
  private readonly buildGhostWire: THREE.LineSegments;
  private readonly buildGhostMat: THREE.MeshStandardMaterial;
  private readonly buildGhostWireMat: THREE.LineBasicMaterial;

  // CTF Flag 3D Relic
  private readonly ctfFlagGroup: THREE.Group;
  private readonly ctfBannerMesh: THREE.Mesh;

  // Camera & graphics state
  private viewWidth = 1280;
  private viewHeight = 800;
  private viewPreset: CameraViewPreset = 'tactical';
  private currentPitchDeg = CAMERA_PRESET_PITCH.tactical;
  private renderScale = 1.0;
  private resolutionPreset: ResolutionPreset = 'auto';
  private shadowsEnabled = true;

  // Disposables created directly by world renderer
  private readonly localGeometries: THREE.BufferGeometry[] = [];
  private readonly localMaterials: THREE.Material[] = [];
  private pendingSyncTimerId: number | null = null;
  private disposed = false;

  constructor(container: HTMLElement, worldWidth: number, worldHeight: number, mapCols: number, mapRows: number) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.shadowsEnabled = !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = this.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.setAttribute('data-testid', 'ant-colony-webgl');
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Scene with deep obsidian subterranean backdrop & matching FogExp2
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x09070a);
    this.scene.fog = new THREE.FogExp2(0x09070a, 0.00018);

    // Mandatory studio environment map via RoomEnvironment (tuned intensity so dark cavern floor stays rich)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // RTS PerspectiveCamera
    this.camera = new THREE.PerspectiveCamera(DEFAULT_RTS_FOV, 16 / 9, 25, 9000);

    // Balanced Warm/Cool Subterranean Lighting Rig (High Figure-Ground Contrast)
    const hemi = new THREE.HemisphereLight(0x88a8dc, 0x261710, 0.68);
    hemi.position.set(0, 600, 0);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe0b5, 1.75);
    this.keyLight.position.set(worldWidth * 0.5 + 420, 760, worldHeight * 0.5 + 360);
    this.keyLight.target.position.set(worldWidth * 0.5, 0, worldHeight * 0.5);
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.width = 1024;
      this.keyLight.shadow.mapSize.height = 1024;
      const d = 840;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 120;
      this.keyLight.shadow.camera.far = 2200;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.04;
    }

    const rimLight = new THREE.DirectionalLight(0x7caeff, 0.55);
    rimLight.position.set(-480, 360, -520);
    this.scene.add(rimLight);

    // Dynamic subterranean warm golden halo following the Queen (focused glow without washing out the soil)
    this.queenLight = new THREE.PointLight(0xffb454, 1.15, 340, 1.8);
    this.queenLight.position.set(worldWidth * 0.5, 82, worldHeight * 0.5);
    this.scene.add(this.queenLight);

    // Procedural PBR texture pack & 3D model library
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTexturePack(maxAniso);
    this.models = new ColonyModelLibrary(this.textures.contactShadow, maxAniso);

    // Initialize world-space Fog of War texture & shared uniforms BEFORE creating terrain materials
    this.fogShaderUniforms = {
      uFowMap: { value: null },
      uFowWorldSize: { value: new THREE.Vector2(Math.max(1, worldWidth), Math.max(1, worldHeight)) },
      uFowEnabled: { value: 1.0 },
    };
    this.initFogOfWarTexture(worldWidth, worldHeight, mapCols, mapRows);

    // 3 Sculpted 3D Environment Rock Variants (Steep Basalt, Sharp Mineral Schist + Golden Veins, Natural Boulder)
    this.rockWallGeos = [
      this.trackGeo(createBasaltBoulderGeometry()),
      this.trackGeo(createSchistBoulderGeometry()),
      this.trackGeo(createNaturalBoulderGeometry()),
    ];
    this.rockSchistVeinsGeo = this.trackGeo(createSchistVeinsGeometry());
    this.rockWallMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.textures.rockWallAlbedo,
          bumpMap: this.textures.rockWallBump,
          bumpScale: 5.5,
          roughness: 0.78,
          metalness: 0.14,
          flatShading: true,
        })
      )
    );
    this.rockSchistVeinsMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xb45309,
          emissiveIntensity: 0.68,
          metalness: 0.72,
          roughness: 0.24,
        })
      )
    );

    this.mucusGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.64, TILE_SIZE * 0.68, 2.2, 10));
    this.mucusMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.textures.mucusAlbedo,
          bumpMap: this.textures.mucusBump,
          bumpScale: 2.2,
          emissive: 0x3b0764,
          emissiveIntensity: 0.42,
          roughness: 0.28,
          metalness: 0.12,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      )
    );

    // Build subterranean cavern floor & natural perimeter cliffs (all world-space fog shaded)
    this.initCavernFloorAndCliffs(worldWidth, worldHeight);

    // Instanced VFX: Projectiles, Particles, Beacons
    const projGeo = this.trackGeo(new THREE.OctahedronGeometry(5.5, 0));
    const projMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x333333,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.2,
      })
    );
    this.projectileMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES);
    this.projectileMesh.count = 0;
    this.projectileMesh.frustumCulled = false;
    this.scene.add(this.projectileMesh);

    const partGeo = this.trackGeo(new THREE.DodecahedronGeometry(3.5, 0));
    const partMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      })
    );
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleMesh.count = 0;
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    const beaconGeo = this.trackGeo(new THREE.RingGeometry(18, 25, 24));
    beaconGeo.rotateX(-Math.PI / 2);
    const beaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    this.beaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, MAX_BEACONS);
    this.beaconMesh.count = 0;
    this.beaconMesh.frustumCulled = false;
    this.scene.add(this.beaconMesh);

    // 3D Build Placement Ghost
    this.buildGhostGroup = new THREE.Group();
    this.buildGhostGroup.visible = false;
    const ghostBoxGeo = this.trackGeo(new THREE.BoxGeometry(1, 24, 1));
    this.buildGhostMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    this.buildGhostBox = new THREE.Mesh(ghostBoxGeo, this.buildGhostMat);
    this.buildGhostBox.position.y = 12;
    this.buildGhostGroup.add(this.buildGhostBox);

    const ghostEdgeGeo = this.trackGeo(new THREE.EdgesGeometry(ghostBoxGeo));
    this.buildGhostWireMat = this.trackMat(
      new THREE.LineBasicMaterial({ color: 0x34d399 })
    );
    this.buildGhostWire = new THREE.LineSegments(ghostEdgeGeo, this.buildGhostWireMat);
    this.buildGhostWire.position.y = 12;
    this.buildGhostGroup.add(this.buildGhostWire);
    this.scene.add(this.buildGhostGroup);

    // 3D Sacred CTF Relic Flag
    this.ctfFlagGroup = new THREE.Group();
    this.ctfFlagGroup.visible = false;
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(1.6, 2.2, 54, 8));
    const poleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 })
    );
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 27;
    this.ctfFlagGroup.add(pole);

    const bannerGeo = this.trackGeo(new THREE.BoxGeometry(28, 16, 1.5));
    const bannerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0.35,
      })
    );
    this.ctfBannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    this.ctfBannerMesh.position.set(14, 44, 0);
    this.ctfFlagGroup.add(this.ctfBannerMesh);

    const ctfRingGeo = this.trackGeo(new THREE.RingGeometry(24, 31, 28));
    ctfRingGeo.rotateX(-Math.PI / 2);
    const ctfRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65, depthWrite: false })
    );
    const ctfRing = new THREE.Mesh(ctfRingGeo, ctfRingMat);
    ctfRing.position.y = 1.2;
    this.ctfFlagGroup.add(ctfRing);
    this.scene.add(this.ctfFlagGroup);

    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    // Pre-warm shaders on GPU (skip on software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.localGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.localMaterials.push(m);
    return m;
  }

  private initCavernFloorAndCliffs(worldWidth: number, worldHeight: number) {
    // Extended floor plane far beyond map borders so no void edge ever shows
    const margin = 2400;
    const totalW = worldWidth + margin * 2;
    const totalH = worldHeight + margin * 2;

    this.textures.floorAlbedo.repeat.set(totalW / 240, totalH / 240);
    this.textures.floorBump.repeat.set(totalW / 240, totalH / 240);

    const floorGeo = this.trackGeo(new THREE.PlaneGeometry(totalW, totalH, 1, 1));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.textures.floorAlbedo,
          bumpMap: this.textures.floorBump,
          bumpScale: 4.5,
          roughness: 0.9,
          metalness: 0.04,
        })
      )
    );
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.position.set(worldWidth * 0.5, 0, worldHeight * 0.5);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Outer natural basalt canyon perimeter ring framing the map smoothly
    const cliffGeo = this.trackGeo(new THREE.DodecahedronGeometry(62, 0));
    const cliffMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0x1a1c24,
          map: this.textures.rockWallAlbedo,
          bumpMap: this.textures.rockWallBump,
          bumpScale: 5,
          roughness: 0.9,
          metalness: 0.08,
        })
      )
    );
    const step = 140;
    const positions: Array<[number, number, number]> = [];
    for (let x = -step; x <= worldWidth + step; x += step) {
      positions.push([x, -85, 1]);
      positions.push([x, worldHeight + 85, 1]);
    }
    for (let z = 0; z <= worldHeight; z += step) {
      positions.push([-85, z, 1]);
      positions.push([worldWidth + 85, z, 1]);
    }
    this.outerCliffMesh = new THREE.InstancedMesh(cliffGeo, cliffMat, positions.length);
    positions.forEach(([x, z], i) => {
      const h = 0.42 + ((i * 37) % 10) * 0.025;
      _dummy.position.set(x, 16 * h, z);
      _dummy.rotation.set(((i * 19) % 10) * 0.08, (i * 1.1) % (Math.PI * 2), 0);
      _dummy.scale.set(1.3, h, 1.3);
      _dummy.updateMatrix();
      this.outerCliffMesh!.setMatrixAt(i, _dummy.matrix);
    });
    this.outerCliffMesh.instanceMatrix.needsUpdate = true;
    this.outerCliffMesh.computeBoundingSphere();
    this.scene.add(this.outerCliffMesh);
  }

  /**
   * Injects exact world-space XZ Fog of War sampling directly into a terrain MeshStandardMaterial.
   * Because every floor, wall, mucus and cliff fragment samples the fog texture at its exact
   * (worldX, worldZ) coordinate, there is ZERO perspective parallax drift at any camera angle
   * or aspect ratio (desktop or mobile portrait), and player buildings/units are never covered
   * by an elevated fog plane.
   */
  private applyWorldFogShader<T extends THREE.MeshStandardMaterial>(mat: T): T {
    const uniforms = this.fogShaderUniforms;
    mat.customProgramCacheKey = () => 'ant_colony_world_fow_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uFowMap = uniforms.uFowMap;
      shader.uniforms.uFowWorldSize = uniforms.uFowWorldSize;
      shader.uniforms.uFowEnabled = uniforms.uFowEnabled;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vFowWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          vec4 fowWorldPos = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            fowWorldPos = batchingMatrix * fowWorldPos;
          #endif
          #ifdef USE_INSTANCING
            fowWorldPos = instanceMatrix * fowWorldPos;
          #endif
          fowWorldPos = modelMatrix * fowWorldPos;
          vFowWorldPos = fowWorldPos.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFowMap;
          uniform vec2 uFowWorldSize;
          uniform float uFowEnabled;
          varying vec3 vFowWorldPos;`
        )
        .replace(
          '#include <fog_fragment>',
          `#include <fog_fragment>
          if ( uFowEnabled > 0.5 ) {
            vec2 fowUv = vec2(
              vFowWorldPos.x / uFowWorldSize.x,
              1.0 - ( vFowWorldPos.z / uFowWorldSize.y )
            );
            float fowAlpha = 0.96;
            if ( fowUv.x >= 0.0 && fowUv.x <= 1.0 && fowUv.y >= 0.0 && fowUv.y <= 1.0 ) {
              fowAlpha = texture2D( uFowMap, fowUv ).a;
            }
            vec3 fowColor = vec3( 0.014, 0.011, 0.022 );
            gl_FragColor.rgb = mix( gl_FragColor.rgb, fowColor, clamp( fowAlpha, 0.0, 0.96 ) );
          }`
        );
    };
    return mat;
  }

  private createFogRadialBrush(radius: number, stops: Array<[number, string]>): HTMLCanvasElement {
    const size = Math.ceil(radius * 2) + 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gCtx = c.getContext('2d')!;
    const half = size * 0.5;
    const grad = gCtx.createRadialGradient(half, half, 1.5, half, half, radius);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(half, half, radius, 0, Math.PI * 2);
    gCtx.fill();
    return c;
  }

  private initFogOfWarTexture(worldWidth: number, worldHeight: number, mapCols: number, mapRows: number) {
    const pxPerTile = 8;
    const texW = Math.max(8, mapCols * pxPerTile);
    const texH = Math.max(8, mapRows * pxPerTile);
    this.fogMapCols = mapCols;
    this.fogMapRows = mapRows;

    if (!this.fogCanvas) {
      this.fogCanvas = document.createElement('canvas');
    }
    this.fogCanvas.width = texW;
    this.fogCanvas.height = texH;
    this.fogCtx = this.fogCanvas.getContext('2d')!;
    this.fogCtx.fillStyle = 'rgba(0, 0, 0, 0.96)';
    this.fogCtx.fillRect(0, 0, texW, texH);

    if (!this.fogMaskCanvas) {
      this.fogMaskCanvas = document.createElement('canvas');
    }
    this.fogMaskCanvas.width = texW;
    this.fogMaskCanvas.height = texH;
    this.fogMaskCtx = this.fogMaskCanvas.getContext('2d')!;

    // Pre-bake smooth radial brushes ONCE on 8px/tile grid
    this.fogVisibleBrush = this.createFogRadialBrush(11.5, [
      [0, 'rgba(0, 0, 0, 1)'],
      [0.62, 'rgba(0, 0, 0, 0.98)'],
      [0.86, 'rgba(0, 0, 0, 0.45)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.fogExploredBrush = this.createFogRadialBrush(10.5, [
      [0, 'rgba(0, 0, 0, 1)'],
      [0.64, 'rgba(0, 0, 0, 0.92)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.lastFogVersion = -1;

    if (this.fogTexture) {
      this.fogTexture.dispose();
    }
    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas);
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.magFilter = THREE.LinearFilter;
    this.fogTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.fogTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.fogTexture.generateMipmaps = false;

    this.fogShaderUniforms.uFowMap.value = this.fogTexture;
    this.fogShaderUniforms.uFowWorldSize.value.set(Math.max(1, worldWidth), Math.max(1, worldHeight));
  }

  public getCameraViewPreset(): CameraViewPreset {
    return this.viewPreset;
  }

  public setCameraViewPreset(preset: CameraViewPreset) {
    this.viewPreset = preset;
  }

  public toggleCameraViewPreset(): CameraViewPreset {
    this.viewPreset = this.viewPreset === 'tactical' ? 'cinematic' : 'tactical';
    return this.viewPreset;
  }

  public async loadCustomGlbModel(key: string, url: string, targetHeight = 28): Promise<void> {
    await this.models.loadCustomGlb(key, url, targetHeight);
    this.antRigs.forEach((rig) => {
      this.disposeAntRigOverrides(rig);
      this.scene.remove(rig.root);
    });
    this.antRigs.clear();
    this.enemyRigs.forEach((rig) => this.scene.remove(rig.root));
    this.enemyRigs.clear();
    this.buildingRigs.forEach((rig) => {
      this.disposeBuildingRigOverrides(rig);
      this.scene.remove(rig.root);
    });
    this.buildingRigs.clear();
  }

  public applyGraphicsSettings(opts: {
    renderScale: number;
    resolution: ResolutionPreset;
    shadows: boolean;
  }) {
    if (this.disposed) return;
    this.renderScale = opts.renderScale;
    this.resolutionPreset = opts.resolution;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const pixelRatio = computeEffectivePixelRatio(
      dpr,
      this.renderScale,
      this.resolutionPreset,
      this.viewWidth,
      this.viewHeight,
      this.isSoftwareGl
    );
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.viewWidth, this.viewHeight, false);

    const enableShadows = !this.isSoftwareGl && opts.shadows;
    this.shadowsEnabled = enableShadows;
    this.renderer.shadowMap.enabled = enableShadows;
    this.keyLight.castShadow = enableShadows;
    for (let v = 0; v < 3; v++) {
      const rm = this.rockWallMeshes[v];
      if (rm) rm.castShadow = enableShadows;
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  public resize(width: number, height: number) {
    if (this.disposed) return;
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const pixelRatio = computeEffectivePixelRatio(
      dpr,
      this.renderScale,
      this.resolutionPreset,
      this.viewWidth,
      this.viewHeight,
      this.isSoftwareGl
    );
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.viewWidth, this.viewHeight, false);
    this.camera.aspect = this.viewWidth / this.viewHeight;
    this.camera.updateProjectionMatrix();
  }

  public updateCameraImmediate(
    cameraX: number,
    cameraY: number,
    cameraZoom: number,
    viewWidth: number,
    viewHeight: number,
    shakeX = 0,
    shakeY = 0
  ) {
    this.viewWidth = Math.max(1, viewWidth);
    this.viewHeight = Math.max(1, viewHeight);
    applyRtsCameraTransform(this.camera, {
      cameraX,
      cameraY,
      cameraZoom,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      pitchDeg: this.currentPitchDeg,
      shakeX,
      shakeY,
    });
  }

  public screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return raycastScreenToGround(sx, sy, this.viewWidth, this.viewHeight, this.camera);
  }

  public worldToScreen(wx: number, wy: number, heightY = 0): { x: number; y: number; visible: boolean } {
    return projectWorldToScreen(wx, wy, heightY, this.viewWidth, this.viewHeight, this.camera);
  }

  /**
   * Software WebGL pacing helper per threejs skill: waits for gl.fenceSync completion
   * and pauses 80 ms before invoking next tick so CPU WebGL never starves browser/Playwright.
   */
  public afterDraw(cb: () => void) {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.pendingSyncTimerId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.pendingSyncTimerId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.pendingSyncTimerId = window.setTimeout(() => {
          if (!this.disposed) cb();
        }, 80);
      }
    };
    this.pendingSyncTimerId = window.setTimeout(poll, 5);
  }

  public cancelPendingSync() {
    if (this.pendingSyncTimerId !== null) {
      clearTimeout(this.pendingSyncTimerId);
      this.pendingSyncTimerId = null;
    }
  }

  private syncTerrainInstancedMeshes(tiles: MapTile[]) {
    // Build fast lightweight signature for blocked walls + damage buckets + mucus count
    let dirtCount = 0;
    let rockCount = 0;
    let mucusCount = 0;
    let wallHash = 0;
    let mucusHash = 0;

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.blocked) {
        const hpBucket = Math.ceil((t.hp / Math.max(1, t.maxHp)) * 4);
        wallHash = (wallHash * 31 + i * 7 + hpBucket) | 0;
        if (t.type === 'wall_rock') rockCount++;
        else dirtCount++;
      } else if (t.hasMucus) {
        mucusCount++;
        mucusHash = (mucusHash * 31 + i * 13) | 0;
      }
    }

    const wallSig = `${dirtCount}_${rockCount}_${wallHash}`;
    if (wallSig !== this.lastTerrainSignature) {
      this.lastTerrainSignature = wallSig;
      this.rebuildWallMeshes(tiles, dirtCount, rockCount);
    }

    const mucusSig = `${mucusCount}_${mucusHash}`;
    if (mucusSig !== this.lastMucusSignature) {
      this.lastMucusSignature = mucusSig;
      this.rebuildMucusMesh(tiles, mucusCount);
    }
  }

  private rebuildWallMeshes(tiles: MapTile[], _dirtCount: number, _rockCount: number) {
    // All blocked cavern wall tiles (both wall_dirt and wall_rock) render as sculpted 3D rock boulders
    // across our 3 variants (0 = Steep Basalt, 1 = Sharp Mineral Schist, 2 = Natural Boulder).
    const rockCounts: [number, number, number] = [0, 0, 0];
    let veinsNeeded = 0;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.blocked) {
        const variant = selectRockVariant(t.col, t.row);
        rockCounts[variant]++;
        if (variant === 1 && t.type === 'wall_rock') {
          veinsNeeded++;
        }
      }
    }

    for (let v = 0; v < 3; v++) {
      const needed = rockCounts[v];
      if (!this.rockWallMeshes[v] || needed > this.rockWallCapacities[v]) {
        const old = this.rockWallMeshes[v];
        if (old) {
          this.scene.remove(old);
          old.dispose();
        }
        this.rockWallCapacities[v] = Math.max(needed, Math.ceil(tiles.length * 0.5), 64);
        const mesh = new THREE.InstancedMesh(
          this.rockWallGeos[v],
          this.rockWallMat,
          this.rockWallCapacities[v]
        );
        mesh.castShadow = this.shadowsEnabled;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this.rockWallMeshes[v] = mesh;
      }
    }

    if (!this.rockSchistVeinsMesh || veinsNeeded > this.rockSchistVeinsCapacity) {
      if (this.rockSchistVeinsMesh) {
        this.scene.remove(this.rockSchistVeinsMesh);
        this.rockSchistVeinsMesh.dispose();
      }
      this.rockSchistVeinsCapacity = Math.max(veinsNeeded, Math.ceil(tiles.length * 0.3), 32);
      this.rockSchistVeinsMesh = new THREE.InstancedMesh(
        this.rockSchistVeinsGeo,
        this.rockSchistVeinsMat,
        this.rockSchistVeinsCapacity
      );
      this.rockSchistVeinsMesh.castShadow = false;
      this.rockSchistVeinsMesh.receiveShadow = false;
      this.rockSchistVeinsMesh.frustumCulled = false;
      this.scene.add(this.rockSchistVeinsMesh);
    }

    const rockInsts = this.rockWallMeshes as [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh];
    const veinsInst = this.rockSchistVeinsMesh;
    const rIdx: [number, number, number] = [0, 0, 0];
    let veinIdx = 0;

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (!t.blocked) continue;
      const cx = t.x + TILE_SIZE * 0.5;
      const cz = t.y + TILE_SIZE * 0.5;
      const seed = Math.sin(t.col * 12.9898 + t.row * 78.233) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const hpRatio = THREE.MathUtils.clamp(t.hp / Math.max(1, t.maxHp), 0.25, 1.0);
      const isHardRock = t.type === 'wall_rock';
      const variant = selectRockVariant(t.col, t.row);

      const hScale = (isHardRock ? 0.94 + frac * 0.24 : 0.84 + frac * 0.22) * (0.4 + hpRatio * 0.6);
      const xzScale = (isHardRock ? 1.38 : 1.34) + frac * 0.18;
      const yaw = ((t.col * 17 + t.row * 31) % 12) * (Math.PI / 6);

      // Sculpted boulder geometries are grounded cleanly at Y = 0
      _dummy.position.set(cx, 0, cz);
      _dummy.rotation.set(0, yaw, 0);
      _dummy.scale.set(xzScale, hScale, xzScale);
      _dummy.updateMatrix();

      const idx = rIdx[variant];
      rockInsts[variant].setMatrixAt(idx, _dummy.matrix);

      const tint = 0.84 + frac * 0.24;
      if (isHardRock) {
        if (variant === 0) {
          // Steep Basalt: deep slate-blue volcanic basalt
          _color.setRGB(tint * 0.8, tint * 0.86, tint * 1.02);
        } else if (variant === 1) {
          // Sharp Mineral Schist: deep dark charcoal slate with gleaming golden mineral veins
          _color.setRGB(tint * 0.76, tint * 0.78, tint * 0.84);
          veinsInst.setMatrixAt(veinIdx, _dummy.matrix);
          veinIdx++;
        } else {
          // Natural Boulder: rugged dark granite crag
          _color.setRGB(tint * 0.9, tint * 0.88, tint * 0.84);
        }
      } else {
        // Diggable cavern rock (formerly wall_dirt): cohesive weathered grey-stone rock palette
        if (variant === 0) {
          _color.setRGB(tint * 0.94, tint * 0.96, tint * 1.02);
        } else if (variant === 1) {
          _color.setRGB(tint * 0.9, tint * 0.91, tint * 0.94);
        } else {
          _color.setRGB(tint * 1.02, tint * 0.99, tint * 0.93);
        }
      }
      rockInsts[variant].setColorAt(idx, _color);
      rIdx[variant] = idx + 1;
    }

    for (let v = 0; v < 3; v++) {
      const inst = rockInsts[v];
      inst.count = rIdx[v];
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    }

    veinsInst.count = veinIdx;
    veinsInst.instanceMatrix.needsUpdate = true;
  }

  private rebuildMucusMesh(tiles: MapTile[], mucusCount: number) {
    if (mucusCount === 0) {
      if (this.mucusMesh) this.mucusMesh.count = 0;
      return;
    }

    if (!this.mucusMesh || mucusCount > this.mucusCapacity) {
      if (this.mucusMesh) {
        this.scene.remove(this.mucusMesh);
        this.mucusMesh.dispose();
      }
      this.mucusCapacity = Math.max(mucusCount, tiles.length, 64);
      this.mucusMesh = new THREE.InstancedMesh(this.mucusGeo, this.mucusMat, this.mucusCapacity);
      this.mucusMesh.receiveShadow = true;
      this.mucusMesh.frustumCulled = false;
      this.scene.add(this.mucusMesh);
    }

    const inst = this.mucusMesh;
    let idx = 0;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (t.blocked || !t.hasMucus) continue;
      const seed = Math.sin(t.col * 17.3 + t.row * 41.7) * 10000;
      const frac = seed - Math.floor(seed);
      _dummy.position.set(t.x + TILE_SIZE * 0.5, 0.85, t.y + TILE_SIZE * 0.5);
      _dummy.rotation.set(0, frac * Math.PI * 2, 0);
      _dummy.scale.set(0.96 + frac * 0.14, 1, 0.96 + (1 - frac) * 0.14);
      _dummy.updateMatrix();
      inst.setMatrixAt(idx, _dummy.matrix);
      _color.setRGB(0.9 + frac * 0.18, 0.85 + frac * 0.14, 0.98);
      inst.setColorAt(idx, _color);
      idx++;
    }

    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }

  private syncFogOfWar(snap: WorldSyncSnapshot) {
    this.fogShaderUniforms.uFowEnabled.value = snap.isFogOfWarEnabled ? 1.0 : 0.0;
    this.fogShaderUniforms.uFowWorldSize.value.set(Math.max(1, snap.worldWidth), Math.max(1, snap.worldHeight));
    if (!snap.isFogOfWarEnabled) return;

    if (snap.mapCols !== this.fogMapCols || snap.mapRows !== this.fogMapRows) {
      this.initFogOfWarTexture(snap.worldWidth, snap.worldHeight, snap.mapCols, snap.mapRows);
    }

    if (!this.fogCtx || !this.fogMaskCtx || !this.fogTexture || !this.fogCanvas || !this.fogMaskCanvas) return;
    if (this.lastFogVersion === snap.fogManager.fogVersion) {
      return;
    }
    this.lastFogVersion = snap.fogManager.fogVersion;

    const ctx = this.fogCtx;
    const maskCtx = this.fogMaskCtx;
    const cols = snap.mapCols;
    const rows = snap.mapRows;
    const pxPerTile = 8;
    const w = this.fogCanvas.width;
    const h = this.fogCanvas.height;
    const visBrush = this.fogVisibleBrush;
    const expBrush = this.fogExploredBrush;
    if (!visBrush || !expBrush) return;

    const visHalf = visBrush.width * 0.5;
    const expHalf = expBrush.width * 0.5;

    // 1. Build uniform union mask of all EXPLORED + VISIBLE tiles so overlapping stamps never double-lighten
    maskCtx.clearRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      const py = (r + 0.5) * pxPerTile;
      for (let c = 0; c < cols; c++) {
        const state = snap.fogManager.getTileFogState(c, r);
        if (state === FogState.UNEXPLORED) continue;
        const px = (c + 0.5) * pxPerTile;
        maskCtx.drawImage(expBrush, px - expHalf, py - expHalf);
      }
    }

    // 2. Compose final 3-state fog alpha map:
    //    UNEXPLORED -> 0.96, EXPLORED -> ~0.40 (clean readable shadow), VISIBLE -> 0.0 (100% clear)
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1.0;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.96)';
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 0.58;
    ctx.drawImage(this.fogMaskCanvas, 0, 0);

    ctx.globalAlpha = 1.0;
    for (let r = 0; r < rows; r++) {
      const py = (r + 0.5) * pxPerTile;
      for (let c = 0; c < cols; c++) {
        if (snap.fogManager.getTileFogState(c, r) !== FogState.VISIBLE) continue;
        const px = (c + 0.5) * pxPerTile;
        ctx.drawImage(visBrush, px - visHalf, py - visHalf);
      }
    }
    ctx.restore();
    this.fogTexture.needsUpdate = true;
  }

  private syncAnts(snap: WorldSyncSnapshot, viewMinX: number, viewMaxX: number, viewMinY: number, viewMaxY: number) {
    const activeIds = this.activeAntIds;
    activeIds.clear();
    const t = snap.elapsedTime;
    const dt = Math.min(0.1, Math.max(0.001, snap.dt || 1 / 60));
    this.lastAntSyncTime = t;
    const castShadow = this.shadowsEnabled;

    const applyQueenLeg = (leg: QueenLegRig, lp: QueenLegPose) => {
      leg.hipPivot.rotation.y = leg.side * lp.forwardSwing;
      leg.hipPivot.rotation.x = -leg.side * lp.stepLift;
      leg.kneePivot.rotation.x = leg.side * lp.kneeBend;
    };

    for (let i = 0; i < snap.ants.length; i++) {
      const ant = snap.ants[i];
      if (ant.hp <= 0) continue;
      // Hide opposing team units outside Fog of War in PvP/CTF
      const isPlayerUnit = snap.gameMode === 'waves' || !ant.team || ant.team === snap.playerTeam;
      if (
        !isPlayerUnit &&
        snap.isFogOfWarEnabled &&
        !snap.fogManager.isPositionInActiveVision(ant.x, ant.y)
      ) {
        continue;
      }

      activeIds.add(ant.id);
      const antTeam = ant.team || snap.playerTeam || 'red';
      const antQueenType = ant.queenType || snap.queenType || 'standard';
      const desiredCloak = Boolean(ant.isCloaked);
      const desiredTeamKey = antQueenType === 'fire' && (ant.caste === 'queen' || ant.caste === 'titan') ? 'fire' : antTeam;

      let rig = this.antRigs.get(ant.id);
      if (
        !rig ||
        rig.caste !== ant.caste ||
        rig.isCloaked !== desiredCloak ||
        rig.teamColorKey !== desiredTeamKey
      ) {
        if (rig) {
          this.disposeAntRigOverrides(rig);
          this.scene.remove(rig.root);
        }
        rig = this.models.createAntRig(ant.caste, antQueenType, antTeam, desiredCloak, castShadow);
        rig.prevX = ant.x;
        rig.prevY = ant.y;
        rig.prevLegPhase = ant.legPhase;
        rig.walkPhaseAccum = ant.legPhase;
        rig.moveWeight = 0;
        rig.combatWeight = 0;
        rig.lastSeenAttackTime = ant.lastAttackTime;
        rig.strikeStartTime = -999;
        rig.strikeVariant = 0;
        rig.digStartTime = undefined;
        rig.lastSeenBuildTime = ant.lastBuildTime ?? 0;
        rig.buildStartTime = -999;
        rig.idleDuration = 0;
        rig.nextFidgetDelay = 3.2;
        rig.activeFidgetType = -1;
        rig.fidgetStartTime = -999;
        rig.fidgetCounter = 0;
        rig.moveOrderCount = 0;
        rig.lastTargetX = undefined;
        rig.lastTargetY = undefined;
        rig.movingDuration = 0;
        rig.moveWingBeatStartTime = -999;
        rig.moveWingBeatCount = 0;
        rig.nextMoveWingBeatDelay = getNextMoveWingBeatDelay(0);
        rig.lastSeenHarvestTime = ant.lastHarvestTime ?? 0;
        rig.harvestStartTime = -999;
        rig.lastSeenDepositTime = ant.lastDepositTime ?? 0;
        rig.depositStartTime = -999;
        rig.lastSeenMorphCompleteTime = ant.lastMorphCompleteTime ?? 0;
        rig.morphHatchStartTime = -999;
        this.antRigs.set(ant.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(ant.x, 0, ant.y);

      // Detect actual displacement & legPhase progression (engine pathfinding updates x/y/legPhase directly)
      const dx = rig.prevX !== undefined ? ant.x - rig.prevX : 0;
      const dy = rig.prevY !== undefined ? ant.y - rig.prevY : 0;
      const movedDist = Math.hypot(dx, dy);
      const legPhaseDelta = rig.prevLegPhase !== undefined ? Math.abs(ant.legPhase - rig.prevLegPhase) : 0;
      rig.prevX = ant.x;
      rig.prevY = ant.y;
      rig.prevLegPhase = ant.legPhase;

      const isMoving = movedDist > 0.08 || legPhaseDelta > 0.002;
      if (isMoving) {
        rig.walkPhaseAccum = (rig.walkPhaseAccum ?? 0) + (movedDist > 0.08 ? movedDist * 0.24 : legPhaseDelta * 0.9);
      }
      rig.moveWeight = THREE.MathUtils.damp(rig.moveWeight ?? 0, isMoving ? 1 : 0, isMoving ? 16 : 10, dt);

      // Detect fresh melee strike triggers from ant.lastAttackTime
      if (ant.lastAttackTime > 0 && ant.lastAttackTime !== rig.lastSeenAttackTime) {
        rig.lastSeenAttackTime = ant.lastAttackTime;
        rig.strikeStartTime = t;
        rig.strikeVariant = ((rig.strikeVariant ?? -1) + 1) % 3;
      }

      // Detect fresh royal building construction trigger from ant.lastBuildTime
      const buildTs = ant.lastBuildTime ?? 0;
      if (buildTs > 0 && buildTs !== rig.lastSeenBuildTime) {
        rig.lastSeenBuildTime = buildTs;
        rig.buildStartTime = t;
      }

      // Detect fresh Resource Worker harvest & deposit animation triggers
      const harvestTs = ant.lastHarvestTime ?? 0;
      if (harvestTs > 0 && harvestTs !== rig.lastSeenHarvestTime) {
        rig.lastSeenHarvestTime = harvestTs;
        rig.harvestStartTime = t;
      }
      const depositTs = ant.lastDepositTime ?? 0;
      if (depositTs > 0 && depositTs !== rig.lastSeenDepositTime) {
        rig.lastSeenDepositTime = depositTs;
        rig.depositStartTime = t;
      }

      // Detect Heavy Artillery Spitter morph completion hatch flash
      const morphTs = ant.lastMorphCompleteTime ?? 0;
      if (morphTs > 0 && morphTs !== rig.lastSeenMorphCompleteTime) {
        rig.lastSeenMorphCompleteTime = morphTs;
        rig.morphHatchStartTime = t;
      }

      // Follow player Queen with warm dynamic subterranean PointLight
      if (ant.caste === 'queen' && isPlayerUnit) {
        this.queenLight.position.set(ant.x, 86, ant.y);
        this.queenLight.color.setHex(snap.queenType === 'fire' ? 0xff7838 : 0xffc66d);
      }

      // Skip detailed sub-part animations when unit is far off-screen
      const inView = ant.x >= viewMinX && ant.x <= viewMaxX && ant.y >= viewMinY && ant.y <= viewMaxY;
      rig.root.visible = inView;
      if (!inView) continue;

      rig.bodyPivot.rotation.y = simAngleToThreeYaw(ant.angle);

      // Classic Queen full articulated walk gait + 3-hit melee combo + construction bio-weaving + 3 idle fidgets
      if (rig.queenLegPivots && rig.upperTorsoPivot && rig.queenScaleGroup) {
        const strikeDuration = 0.52;
        if (rig.strikeStartTime !== undefined && rig.strikeStartTime > t) {
          rig.strikeStartTime = -999;
        }
        const sinceStrike = rig.strikeStartTime !== undefined ? t - rig.strikeStartTime : 999;
        let strikeProgress = sinceStrike >= 0 && sinceStrike <= strikeDuration ? sinceStrike / strikeDuration : -1;
        let activeStrikeVariant = rig.strikeVariant ?? 0;
        if (ant.state === 'digging') {
          if (rig.digStartTime === undefined || rig.digStartTime > t) {
            rig.digStartTime = t;
          }
          if (strikeProgress < 0) {
            const digCycle = Math.max(0, t - rig.digStartTime) * 2.1;
            strikeProgress = digCycle - Math.floor(digCycle);
            activeStrikeVariant = Math.floor(digCycle) % 3;
          }
        } else {
          rig.digStartTime = undefined;
        }
        const isAttackingOrCombat =
          ant.state === 'attacking' || ant.state === 'digging' || strikeProgress >= 0;

        // Royal bio-weaving construction window (5.0s synced for Harvest Nest, 1.6s fallback)
        const buildDuration =
          ant.lastBuildDuration && ant.lastBuildDuration > 0 ? ant.lastBuildDuration : 1.6;
        if (rig.buildStartTime !== undefined && rig.buildStartTime > t) {
          rig.buildStartTime = -999;
        }
        const sinceBuild = rig.buildStartTime !== undefined ? t - rig.buildStartTime : 999;
        const buildProgress = sinceBuild >= 0 && sinceBuild <= buildDuration ? sinceBuild / buildDuration : -1;

        rig.combatWeight = THREE.MathUtils.damp(
          rig.combatWeight ?? 0,
          isAttackingOrCombat ? 1 : 0,
          isAttackingOrCombat ? 14 : 7,
          dt
        );

        // Idle fidget scheduler: plays only when calm & stationary; cancels instantly on any move/combat/build
        const isCalmIdle = !isMoving && !isAttackingOrCombat && buildProgress < 0 && (rig.moveWeight ?? 0) < 0.08;
        let fidgetType: QueenIdleFidgetType = rig.activeFidgetType ?? -1;
        let fidgetProgress = -1;
        let fidgetSide: -1 | 1 = Math.floor(Math.max(0, (rig.fidgetCounter ?? 1) - 1) / 3) % 2 === 0 ? 1 : -1;

        if (!isCalmIdle) {
          rig.idleDuration = 0;
          rig.activeFidgetType = -1;
          fidgetType = -1;
          fidgetProgress = -1;
        } else {
          if (fidgetType >= 0) {
            if (rig.fidgetStartTime !== undefined && rig.fidgetStartTime > t) {
              rig.fidgetStartTime = t;
            }
            const fDur = QUEEN_IDLE_FIDGET_DURATIONS[fidgetType as 0 | 1 | 2];
            const elapsedF = t - (rig.fidgetStartTime ?? t);
            if (elapsedF >= 0 && elapsedF <= fDur) {
              fidgetProgress = elapsedF / fDur;
            } else {
              // Fidget completed -> schedule next calm pause (4.2s - 5.4s)
              rig.activeFidgetType = -1;
              fidgetType = -1;
              rig.idleDuration = 0;
              rig.nextFidgetDelay = 4.2 + ((rig.fidgetCounter ?? 0) % 3) * 0.6;
            }
          } else {
            rig.idleDuration = (rig.idleDuration ?? 0) + dt;
            if (rig.idleDuration >= (rig.nextFidgetDelay ?? 3.2)) {
              const count = rig.fidgetCounter ?? 0;
              const nextType = (count % 3) as 0 | 1 | 2;
              rig.activeFidgetType = nextType;
              rig.fidgetStartTime = t;
              rig.fidgetCounter = count + 1;
              fidgetType = nextType;
              fidgetProgress = 0;
              fidgetSide = Math.floor(count / 3) % 2 === 0 ? 1 : -1;
            }
          }
        }

        // Occasional wing-beat bursts when given movement orders and periodically during longer walks
        if (ant.targetPos) {
          const isNewMoveTarget =
            rig.lastTargetX === undefined ||
            rig.lastTargetY === undefined ||
            Math.hypot(ant.targetPos.x - rig.lastTargetX, ant.targetPos.y - rig.lastTargetY) > 12;
          if (isNewMoveTarget) {
            rig.lastTargetX = ant.targetPos.x;
            rig.lastTargetY = ant.targetPos.y;
            const nextOrderCount = (rig.moveOrderCount ?? 0) + 1;
            rig.moveOrderCount = nextOrderCount;
            const sinceLastBeat = t - (rig.moveWingBeatStartTime ?? -999);
            if (
              !isAttackingOrCombat &&
              buildProgress < 0 &&
              sinceLastBeat >= 2.6 &&
              shouldTriggerMoveOrderWingBeat(nextOrderCount)
            ) {
              rig.moveWingBeatStartTime = t;
              rig.movingDuration = 0;
              const beatIdx = (rig.moveWingBeatCount ?? 0) + 1;
              rig.moveWingBeatCount = beatIdx;
              rig.nextMoveWingBeatDelay = getNextMoveWingBeatDelay(beatIdx);
            }
          }
        } else {
          rig.lastTargetX = undefined;
          rig.lastTargetY = undefined;
        }

        if (rig.moveWingBeatStartTime !== undefined && rig.moveWingBeatStartTime > t) {
          rig.moveWingBeatStartTime = -999;
        }
        let sinceMoveBeat = t - (rig.moveWingBeatStartTime ?? -999);
        const isActivelyWalking = isMoving && !isAttackingOrCombat && buildProgress < 0;
        if (!isActivelyWalking) {
          rig.movingDuration = 0;
        } else if (sinceMoveBeat > QUEEN_MOVE_WING_BEAT_DURATION) {
          rig.movingDuration = (rig.movingDuration ?? 0) + dt;
          if (rig.movingDuration >= (rig.nextMoveWingBeatDelay ?? 2.8)) {
            rig.moveWingBeatStartTime = t;
            sinceMoveBeat = 0;
            rig.movingDuration = 0;
            const beatIdx = (rig.moveWingBeatCount ?? 0) + 1;
            rig.moveWingBeatCount = beatIdx;
            rig.nextMoveWingBeatDelay = getNextMoveWingBeatDelay(beatIdx);
          }
        }
        const moveWingBeatProgress =
          sinceMoveBeat >= 0 && sinceMoveBeat <= QUEEN_MOVE_WING_BEAT_DURATION
            ? sinceMoveBeat / QUEEN_MOVE_WING_BEAT_DURATION
            : -1;

        const pose = evaluateClassicQueenPose(
          {
            time: t,
            walkPhase: rig.walkPhaseAccum ?? ant.legPhase,
            moveWeight: rig.moveWeight ?? 0,
            combatWeight: rig.combatWeight ?? 0,
            strikeProgress,
            strikeVariant: activeStrikeVariant,
            isDigging: ant.state === 'digging',
            buildProgress,
            fidgetType,
            fidgetProgress,
            fidgetSide,
            moveWingBeatProgress,
          },
          this.queenPose
        );

        rig.queenScaleGroup.position.x = pose.lungeX;
        rig.bodyPivot.position.y = pose.bodyBobY;
        rig.upperTorsoPivot.rotation.set(pose.torsoRoll, pose.torsoYaw, pose.torsoPitch);

        if (rig.headPivot) {
          rig.headPivot.rotation.set(0, pose.headYaw, -0.18 + pose.headPitch);
        }
        if (rig.gasterPivot) {
          rig.gasterPivot.rotation.z = pose.gasterPitch;
        }

        // 4 individually articulated spiny walking legs
        applyQueenLeg(rig.queenLegPivots.midLeft, pose.midLeft);
        applyQueenLeg(rig.queenLegPivots.midRight, pose.midRight);
        applyQueenLeg(rig.queenLegPivots.hindLeft, pose.hindLeft);
        applyQueenLeg(rig.queenLegPivots.hindRight, pose.hindRight);

        // Articulated clawed forearms (shoulder + elbow melee slashes & construction weaving)
        if (rig.leftArmPivot && rig.rightArmPivot) {
          rig.leftArmPivot.rotation.set(0, -1 * pose.leftArm.inwardSweep, pose.leftArm.raise);
          rig.rightArmPivot.rotation.set(0, 1 * pose.rightArm.inwardSweep, pose.rightArm.raise);
        }
        if (rig.leftForearmPivot && rig.rightForearmPivot) {
          rig.leftForearmPivot.rotation.z = pose.leftArm.elbowBend;
          rig.rightForearmPivot.rotation.z = pose.rightArm.elbowBend;
        }

        // Translucent veined wings flutter, stretch buzz & hover flap
        if (rig.leftWingPivot && rig.rightWingPivot) {
          rig.leftWingPivot.rotation.y = pose.wingYaw;
          rig.rightWingPivot.rotation.y = -pose.wingYaw;
          rig.leftWingPivot.rotation.z = pose.wingLift;
          rig.rightWingPivot.rotation.z = pose.wingLift;
        }

        // Mandibles snap wide & shut on melee impact / construction nibble
        const jaw = pose.mandibleSnap;
        rig.mandibles.scale.set(1 + jaw * 0.28, 1 + jaw * 0.12, 1 + jaw * 0.34);

        // Melee claw-slash crescent arc flash on strike impact
        if (rig.meleeSlashArcs) {
          const si = pose.slashIntensity;
          if (si > 0.02) {
            rig.meleeSlashArcs.group.visible = true;
            rig.meleeSlashArcs.mat.opacity = si * 0.78;
            const sScale = 0.72 + si * 0.55;
            rig.meleeSlashArcs.group.scale.setScalar(sScale);
            if (pose.slashTilt === 0) {
              rig.meleeSlashArcs.arcA.rotation.set(Math.PI * 0.5 + 0.48, 0, 0);
              rig.meleeSlashArcs.arcB.visible = true;
              rig.meleeSlashArcs.arcB.rotation.set(Math.PI * 0.5 - 0.48, 0, 0);
            } else {
              rig.meleeSlashArcs.arcA.rotation.set(Math.PI * 0.5 + pose.slashTilt * 0.42, 0, 0);
              rig.meleeSlashArcs.arcB.visible = false;
            }
          } else {
            rig.meleeSlashArcs.group.visible = false;
          }
        }

        // Royal bio-weaving construction hexagonal halo & orb between her claws
        if (rig.buildWeaveVfx) {
          const bi = pose.buildGlowIntensity;
          if (bi > 0.02) {
            rig.buildWeaveVfx.group.visible = true;
            rig.buildWeaveVfx.mat.opacity = bi * 0.85;
            const bScale = 0.68 + bi * 0.55;
            rig.buildWeaveVfx.group.scale.setScalar(bScale);
            rig.buildWeaveVfx.hexRing.rotation.x = t * 4.5;
            rig.buildWeaveVfx.coreOrb.rotation.set(t * 3.2, t * 4.8, 0);
          } else {
            rig.buildWeaveVfx.group.visible = false;
          }
        }

        // Sovereign Ascension golden royal floor sigil & crown halo flare (idle fidget #3)
        if (rig.sovereignAuraVfx) {
          const ai = pose.auraIntensity;
          if (ai > 0.02) {
            rig.sovereignAuraVfx.groundGroup.visible = true;
            rig.sovereignAuraVfx.crownHalo.visible = true;
            rig.sovereignAuraVfx.mat.opacity = ai * 0.72;
            const gScale = 0.78 + ai * 0.34;
            rig.sovereignAuraVfx.groundGroup.scale.setScalar(gScale);
            rig.sovereignAuraVfx.outerRing.rotation.z = t * 1.1;
            rig.sovereignAuraVfx.innerSigil.rotation.z = -t * 1.9;
            const hScale = 0.75 + ai * 0.48;
            rig.sovereignAuraVfx.crownHalo.scale.setScalar(hScale);
            rig.sovereignAuraVfx.crownHalo.rotation.x = t * 2.4;
          } else {
            rig.sovereignAuraVfx.groundGroup.visible = false;
            rig.sovereignAuraVfx.crownHalo.visible = false;
          }
        }
      } else if (rig.resourceWorker) {
        // Custom 3D Resource Worker: 4-leg tetrapod gait, back leather satchel carrying golden food,
        // crouching scoop-and-load harvest animation, and forward-bow tip-and-pour deposit animation
        const rw = rig.resourceWorker;

        if (rig.harvestStartTime !== undefined && rig.harvestStartTime > t) {
          rig.harvestStartTime = -999;
        }
        const sinceHarvest = rig.harvestStartTime !== undefined ? t - rig.harvestStartTime : 999;
        const harvestProgress =
          sinceHarvest >= 0 && sinceHarvest <= WORKER_HARVEST_DURATION
            ? sinceHarvest / WORKER_HARVEST_DURATION
            : -1;

        if (rig.depositStartTime !== undefined && rig.depositStartTime > t) {
          rig.depositStartTime = -999;
        }
        const sinceDeposit = rig.depositStartTime !== undefined ? t - rig.depositStartTime : 999;
        const depositProgress =
          sinceDeposit >= 0 && sinceDeposit <= WORKER_DEPOSIT_DURATION
            ? sinceDeposit / WORKER_DEPOSIT_DURATION
            : -1;

        const carryRatio = ant.carryingAmount > 0 ? Math.min(1, Math.max(0.45, ant.carryingAmount / 10)) : 0;

        const pose = evaluateWorkerPose(
          {
            time: t,
            walkPhase: rig.walkPhaseAccum ?? ant.legPhase,
            moveWeight: rig.moveWeight ?? 0,
            carryRatio,
            harvestProgress,
            depositProgress,
            isAttacking: ant.state === 'attacking' || ant.state === 'digging',
          },
          this.workerPose
        );

        rw.scaleGroup.position.x = pose.lungeX;
        rig.bodyPivot.position.y = pose.bodyBobY;
        rw.upperTorsoPivot.rotation.set(pose.torsoRoll, pose.torsoYaw, pose.torsoPitch);
        rw.headPivot.rotation.set(0, pose.headYaw, -0.18 + pose.headPitch);
        rw.gasterPivot.rotation.z = pose.gasterPitch;
        rw.leftAntennaPivot.rotation.set(0, -pose.antennaTwitch, pose.antennaTwitch * 0.6);
        rw.rightAntennaPivot.rotation.set(0, pose.antennaTwitch, pose.antennaTwitch * 0.6);

        // 4 individually articulated spiny walking legs
        applyQueenLeg(rw.legPivots.midLeft, pose.midLeft);
        applyQueenLeg(rw.legPivots.midRight, pose.midRight);
        applyQueenLeg(rw.legPivots.hindLeft, pose.hindLeft);
        applyQueenLeg(rw.legPivots.hindRight, pose.hindRight);

        // Twin 3-clawed harvesting forearms
        rw.leftArmPivot.rotation.set(0, -1 * pose.leftArm.inwardSweep, pose.leftArm.raise);
        rw.rightArmPivot.rotation.set(0, 1 * pose.rightArm.inwardSweep, pose.rightArm.raise);
        rw.leftForearmPivot.rotation.z = pose.leftArm.elbowBend;
        rw.rightForearmPivot.rotation.z = pose.rightArm.elbowBend;

        // Snapping striated bronze mandibles
        const jaw = pose.mandibleSnap;
        rig.mandibles.scale.set(1 + jaw * 0.28, 1 + jaw * 0.12, 1 + jaw * 0.34);

        // Stitched leather backpack on her back + overflowing golden food nuggets
        rw.backpackPivot.rotation.set(pose.backpackSwayX, 0, pose.backpackPitch);
        rw.backpackPivot.position.y = 8.6 + pose.backpackBounceY;
        const showBackFood = pose.backpackFoodScale > 0.02;
        rw.backpackFoodGroup.visible = showBackFood;
        if (showBackFood) {
          rw.backpackFoodGroup.scale.setScalar(pose.backpackFoodScale);
        }

        // Harvest scoop nugget arcing from claws up over her shoulder into the back satchel
        const showScoop = pose.scoopNuggetVisible && pose.scoopNuggetScale > 0.02;
        rw.scoopNuggetMesh.visible = showScoop;
        if (showScoop) {
          rw.scoopNuggetMesh.position.set(pose.scoopNuggetX, pose.scoopNuggetY, pose.scoopNuggetZ);
          rw.scoopNuggetMesh.scale.setScalar(2.45 * pose.scoopNuggetScale);
          rw.scoopNuggetMesh.rotation.set(t * 7.2, t * 5.4, t * 3.1);
        }

        // Deposit pour cascade: 3 golden food chunks spilling forward out of tipped backpack into nest
        rw.depositPourGroup.visible = pose.depositPourVisible;
        if (pose.depositPourVisible) {
          const baseP = pose.depositPourProgress;
          const nuggets = rw.depositPourNuggets;
          const offsets = [
            { lag: 0.0, z: 0.0, baseS: 2.35 },
            { lag: 0.14, z: -2.2, baseS: 2.0 },
            { lag: 0.26, z: 2.1, baseS: 1.85 },
          ];
          for (let k = 0; k < 3; k++) {
            const spec = offsets[k];
            const mesh = nuggets[k];
            const p = Math.max(0, Math.min(1, (baseP - spec.lag) / (1 - spec.lag)));
            if (p <= 0.01 || p >= 0.99) {
              mesh.visible = false;
            } else {
              mesh.visible = true;
              const inv = 1 - p;
              // Quadratic Bezier pouring from tipped pack mouth (0.5, 14.5) over head (9.5, 16.5) down into nest (19.5, -2.0)
              const px = inv * inv * 0.5 + 2 * inv * p * 9.5 + p * p * 19.5;
              const py = inv * inv * 14.5 + 2 * inv * p * 16.5 + p * p * -2.0;
              const pz = spec.z * (0.45 + p * 0.85);
              mesh.position.set(px, py, pz);
              const fade = p < 0.15 ? p / 0.15 : p > 0.78 ? (1 - p) / 0.22 : 1;
              mesh.scale.setScalar(spec.baseS * fade);
              mesh.rotation.set(t * 8.0 + k * 1.4, t * 6.5 + k, t * 4.2);
            }
          }
        }
      } else if (rig.soldierRig) {
        // Custom 3D Soldier ("Soldat"): armored warrior gait + 3-beat alternating claw-slash & mandible lunge
        const sr = rig.soldierRig;
        if (rig.strikeStartTime !== undefined && rig.strikeStartTime > t) {
          rig.strikeStartTime = -999;
        }
        const sinceStrike = rig.strikeStartTime !== undefined ? t - rig.strikeStartTime : 999;
        let strikeProgress =
          sinceStrike >= 0 && sinceStrike <= SOLDIER_STRIKE_DURATION
            ? sinceStrike / SOLDIER_STRIKE_DURATION
            : -1;
        let activeVariant = rig.strikeVariant ?? 0;
        if (ant.state === 'digging' && strikeProgress < 0) {
          if (rig.digStartTime === undefined || rig.digStartTime > t) rig.digStartTime = t;
          const cyc = Math.max(0, t - rig.digStartTime) * 2.2;
          strikeProgress = cyc - Math.floor(cyc);
          activeVariant = Math.floor(cyc) % 3;
        } else if (ant.state !== 'digging') {
          rig.digStartTime = undefined;
        }

        const sp = evaluateSoldierPose(
          {
            elapsedTime: t,
            seedOffset: (ant.id.charCodeAt(ant.id.length - 1) || 1) * 0.73,
            walkPhase: rig.walkPhaseAccum ?? ant.legPhase,
            moveWeight: rig.moveWeight ?? 0,
            strikeProgress,
            strikeVariant: activeVariant,
          },
          this.soldierPose
        );

        sr.scaleGroup.position.x = sp.bodyLungeX;
        rig.bodyPivot.position.y = sp.bodyLiftY;
        sr.upperTorsoPivot.rotation.set(0, sp.torsoYawY, sp.torsoPitchZ);
        sr.headPivot.rotation.set(0, sp.headYawY, sp.headPitchZ);
        sr.gasterPivot.rotation.z = sp.gasterPitchZ;

        sr.leftArmPivot.rotation.set(0, sp.leftArmSweepY, sp.leftArmSwingZ);
        sr.rightArmPivot.rotation.set(0, sp.rightArmSweepY, sp.rightArmSwingZ);
        sr.leftForearmPivot.rotation.z = sp.leftForearmCurl;
        sr.rightForearmPivot.rotation.z = sp.rightForearmCurl;

        rig.leftLegs.rotation.y = sp.legStrideL;
        rig.rightLegs.rotation.y = sp.legStrideR;
        rig.mandibles.scale.set(1 + sp.mandibleOpen * 0.3, 1, 1 + sp.mandibleOpen * 0.45);

        const showSlash = sp.slashOpacity > 0.02;
        sr.slashGroup.visible = showSlash;
        if (showSlash) {
          sr.slashMat.opacity = sp.slashOpacity;
          sr.slashGroup.scale.setScalar(sp.slashScale);
          sr.slashGroup.rotation.x = sp.slashRollX;
        }
      } else if (rig.titanRig) {
        // Custom 3D Titan ("Titan - Apex Colossus"): colossal double-arm overhead ground slam & stag-horn gore
        const tr = rig.titanRig;
        if (rig.strikeStartTime !== undefined && rig.strikeStartTime > t) {
          rig.strikeStartTime = -999;
        }
        const sinceStrike = rig.strikeStartTime !== undefined ? t - rig.strikeStartTime : 999;
        const strikeProgress =
          sinceStrike >= 0 && sinceStrike <= TITAN_SLAM_DURATION
            ? sinceStrike / TITAN_SLAM_DURATION
            : -1;

        const tp = evaluateTitanPose(
          {
            elapsedTime: t,
            seedOffset: (ant.id.charCodeAt(ant.id.length - 1) || 2) * 0.91,
            walkPhase: rig.walkPhaseAccum ?? ant.legPhase,
            moveWeight: rig.moveWeight ?? 0,
            strikeProgress,
            strikeVariant: rig.strikeVariant ?? 0,
          },
          this.titanPose
        );

        tr.scaleGroup.position.x = tp.bodyLungeX;
        rig.bodyPivot.position.y = tp.bodyLiftY;
        tr.upperTorsoPivot.rotation.set(0, tp.torsoYawY, tp.torsoPitchZ);
        tr.headPivot.rotation.set(0, 0, tp.headPitchZ);
        tr.gasterPivot.rotation.z = tp.gasterPitchZ;

        tr.leftArmPivot.rotation.set(0, tp.leftArmSpreadY, tp.leftArmRaiseZ);
        tr.rightArmPivot.rotation.set(0, tp.rightArmSpreadY, tp.rightArmRaiseZ);
        rig.leftLegs.rotation.y = tp.legStrideL;
        rig.rightLegs.rotation.y = tp.legStrideR;
        rig.mandibles.scale.set(1 + tp.mandibleOpen * 0.25, 1, 1 + tp.mandibleOpen * 0.42);
        tr.ventMat.emissiveIntensity = tp.ventGlowIntensity;

        const showShock = tp.shockwaveOpacity > 0.02;
        tr.shockwaveMesh.visible = showShock;
        if (showShock) {
          tr.shockwaveMat.opacity = tp.shockwaveOpacity;
          const sws = 36 * tp.shockwaveScale;
          tr.shockwaveMesh.scale.set(sws, 1, sws);
        }
      } else if (rig.spitterRig) {
        // Custom 3D Dual-Form Spitter ("Cracheur" Form 1 + "Artilleur Lourd" Form 2 + Egg Cocoon Morph!)
        const spr = rig.spitterRig;
        const form = ant.spitterForm === 'heavy' ? 'heavy' : 'base';
        const fireDur = form === 'heavy' ? SPITTER_HEAVY_RECOIL_DURATION : SPITTER_BASE_RECOIL_DURATION;

        if (rig.strikeStartTime !== undefined && rig.strikeStartTime > t) {
          rig.strikeStartTime = -999;
        }
        const sinceFire = rig.strikeStartTime !== undefined ? t - rig.strikeStartTime : 999;
        const fireProgress = sinceFire >= 0 && sinceFire <= fireDur ? sinceFire / fireDur : -1;

        const isMorphing = Boolean(ant.isMorphing);
        const morphDur = Math.max(0.1, ant.morphDuration || 4.0);
        const morphProgress = isMorphing
          ? THREE.MathUtils.clamp(1 - (ant.morphTimer ?? 0) / morphDur, 0, 1)
          : 0;
        const morphHatchElapsed =
          rig.morphHatchStartTime !== undefined && rig.morphHatchStartTime <= t
            ? t - rig.morphHatchStartTime
            : -1;

        const spPose = evaluateSpitterPose(
          {
            elapsedTime: t,
            seedOffset: (ant.id.charCodeAt(ant.id.length - 1) || 3) * 1.17 + (ant.id.charCodeAt(ant.id.length - 2) || 1) * 0.37,
            form,
            walkPhase: rig.walkPhaseAccum ?? ant.legPhase,
            moveWeight: rig.moveWeight ?? 0,
            fireProgress,
            isMorphing,
            morphProgress,
            morphHatchElapsed,
          },
          this.spitterPose
        );

        // Show/hide Form 1 base gaster vs Form 2 heavy dorsal mortar cannon & sleek gaster
        spr.scaleGroup.visible = spPose.showBaseChassis;
        if (spPose.showBaseChassis) {
          const baseScale = form === 'heavy' ? 1.24 : 1.16;
          spr.scaleGroup.scale.setScalar(baseScale * spPose.unitScale);
          spr.baseGasterGroup.visible = !spPose.showHeavyCannon;
          spr.baseDroolMesh.visible = !spPose.showHeavyCannon;
          spr.heavyGasterGroup.visible = spPose.showHeavyCannon;
          spr.heavyCannonGroup.visible = spPose.showHeavyCannon;

          // Physical backward recoil kickback on Form 1 + siege brace drop on Form 2!
          spr.chassisGroup.position.set(
            spPose.recoilOffsetX,
            spPose.bodyLiftY - spPose.legBraceDrop,
            0
          );
          spr.chassisGroup.rotation.set(spPose.bodyRollX, 0, spPose.bodyPitchZ);

          spr.headPivot.rotation.set(0, spPose.headYawY, spPose.headPitchZ);
          spr.leftAntennaPivot.rotation.set(0, -spPose.antennaWaveL, spPose.antennaWaveL * 0.5);
          spr.rightAntennaPivot.rotation.set(0, spPose.antennaWaveR, spPose.antennaWaveR * 0.5);
          rig.mandibles.scale.set(
            1 + spPose.mandibleOpen * 0.25,
            1,
            1 + spPose.mandibleOpen * 0.45
          );

          if (!spPose.showHeavyCannon) {
            spr.baseGasterGroup.scale.set(
              spPose.gasterScaleXZ,
              spPose.gasterScaleY,
              spPose.gasterScaleXZ
            );
            spr.baseGasterGroup.rotation.z = spPose.gasterPitchZ;
            spr.baseDroolMesh.scale.set(1.2, 2.6 * spPose.droolStretchY, 1.2);
          } else {
            spr.heavyGasterGroup.rotation.z = spPose.gasterPitchZ * 0.6;
            spr.heavyCannonGroup.rotation.y = spPose.cannonYawY;
            spr.cannonBarrelPivot.position.set(spPose.cannonRecoilX, 3.2, 0);
            spr.cannonBarrelPivot.rotation.z = spPose.cannonPitchZ;
            spr.heavyDroolMesh.scale.set(1.15, 2.9 * spPose.droolStretchY, 1.15);
            for (let bi = 0; bi < spr.heavyBladders.length; bi++) {
              const bl = spr.heavyBladders[bi];
              const isUpper = bi % 2 === 0;
              const bp = spPose.bladderPulse;
              bl.scale.set(
                (isUpper ? 3.8 : 3.1) * bp,
                (isUpper ? 4.0 : 3.3) * bp,
                (isUpper ? 3.3 : 2.8) * bp
              );
            }
          }

          spr.acidGlowMat.emissiveIntensity = spPose.acidGlowIntensity;
          rig.leftLegs.rotation.y = spPose.legStrideL;
          rig.rightLegs.rotation.y = spPose.legStrideR;

          // Spit / Heavy Mortar muzzle flash
          const showFlash = spPose.muzzleFlashOpacity > 0.02;
          spr.baseMuzzleFlash.visible = showFlash && !spPose.showHeavyCannon;
          spr.heavyMuzzleFlash.visible = showFlash && spPose.showHeavyCannon;
          if (showFlash) {
            spr.muzzleFlashMat.opacity = spPose.muzzleFlashOpacity;
            const fs = spPose.muzzleFlashScale;
            if (!spPose.showHeavyCannon) {
              spr.baseMuzzleFlash.scale.set(4.5 * fs, 3.6 * fs, 3.6 * fs);
            } else {
              spr.heavyMuzzleFlash.scale.set(6.4 * fs, 5.2 * fs, 5.2 * fs);
            }
          }
        } else {
          spr.baseMuzzleFlash.visible = false;
          spr.heavyMuzzleFlash.visible = false;
        }

        // Mutation Egg Cocoon ("animation d'amélioration comme un œuf")
        spr.cocoonGroup.visible = spPose.cocoonVisible;
        if (spPose.cocoonVisible) {
          spr.cocoonPivot.scale.set(spPose.cocoonScaleXZ, spPose.cocoonScaleY, spPose.cocoonScaleXZ);
          spr.cocoonPivot.rotation.set(spPose.cocoonWobbleX, t * 0.45, spPose.cocoonWobbleZ);
          spr.cocoonMat.emissiveIntensity = spPose.cocoonGlowIntensity;
          spr.cocoonRingMesh.visible = spPose.cocoonRingOpacity > 0.02;
          if (spr.cocoonRingMesh.visible) {
            const rs = 20.5 * spPose.cocoonRingScale;
            spr.cocoonRingMesh.scale.set(rs, 1, rs);
            spr.cocoonRingMesh.rotation.y = t * 2.1;
            spr.cocoonRingMat.opacity = spPose.cocoonRingOpacity;
          }
        }

        // Bright golden-lime hatch burst right as Heavy Artillery Spitter emerges!
        const showHatch = spPose.hatchFlashOpacity > 0.02;
        spr.hatchFlashMesh.visible = showHatch;
        if (showHatch) {
          const hs = spPose.hatchFlashScale;
          spr.hatchFlashMesh.scale.set(18.0 * hs, 20.0 * hs, 18.0 * hs);
          spr.hatchFlashMat.opacity = spPose.hatchFlashOpacity;
        }
      } else if (rig.explosiveLarvaRig) {
        // Bespoke 3D Explosive Larva / Chancre ("Larve Explosive", temp_guard)
        const elr = rig.explosiveLarvaRig;
        if (
          ant.lastAttackTime &&
          ant.lastAttackTime > 0 &&
          rig.lastSeenAttackTime !== ant.lastAttackTime
        ) {
          rig.lastSeenAttackTime = ant.lastAttackTime;
          rig.strikeStartTime = t;
        }
        const attackElapsed =
          rig.strikeStartTime !== undefined ? t - rig.strikeStartTime : -1;
        const seedOffset = ant.x * 0.037 + ant.y * 0.053;

        const elPose = evaluateExplosiveLarvaPose(
          {
            elapsedTime: t,
            seedOffset,
            isMoving,
            isAttacking: ant.state === 'attacking',
            attackElapsed,
            legPhase: ant.legPhase,
          },
          this.explosiveLarvaPose
        );

        elr.chassisGroup.position.set(elPose.bodyOffsetX, elPose.bodyOffsetY, 0);
        elr.chassisGroup.rotation.set(elPose.bodyRollX, 0, elPose.bodyPitchZ);

        elr.sacPivot.scale.set(elPose.sacScaleX, elPose.sacScaleY, elPose.sacScaleZ);
        elr.sacPivot.rotation.set(elPose.sacWobbleX, 0, elPose.sacWobbleZ);
        elr.sacMat.emissiveIntensity = elPose.sacGlowIntensity;

        elr.headPivot.rotation.z = elPose.headPitchZ;
        elr.leftMandiblePivot.rotation.y = -elPose.mandibleSpread;
        elr.rightMandiblePivot.rotation.y = elPose.mandibleSpread;

        // Tripod scuttling gait for the 6 articulated brown-chitin legs
        const legYaws = [0.42, 0.05, -0.34];
        const amp = isMoving ? 0.36 : 0.06;
        const basePhase = isMoving ? ant.legPhase : t * 2.4 + seedOffset;
        for (let li = 0; li < 3; li++) {
          const swingL = Math.sin(basePhase + li * 2.1) * amp;
          const swingR = Math.sin(basePhase + li * 2.1 + Math.PI) * amp;
          if (elr.leftLegPivots[li]) {
            elr.leftLegPivots[li].rotation.y = -legYaws[li] + swingL;
            elr.leftLegPivots[li].rotation.x = Math.max(0, swingL) * 0.28;
          }
          if (elr.rightLegPivots[li]) {
            elr.rightLegPivots[li].rotation.y = legYaws[li] - swingR;
            elr.rightLegPivots[li].rotation.x = -Math.max(0, swingR) * 0.28;
          }
        }

        // Volatile golden acid-blister strike burst & shockwave ring VFX
        const showBurst = elPose.burstOpacity > 0.02;
        elr.burstMesh.visible = showBurst;
        if (showBurst) {
          const bs = 11.5 * elPose.burstScale;
          elr.burstMesh.scale.set(bs, bs * 0.85, bs);
          elr.burstMat.opacity = elPose.burstOpacity;
        }
        const showRing = elPose.burstRingOpacity > 0.02;
        elr.burstRing.visible = showRing;
        if (showRing) {
          const rs = 14.0 * elPose.burstRingScale;
          elr.burstRing.scale.set(rs, 1, rs);
          elr.burstRing.rotation.y = t * 2.4;
          elr.burstRingMat.opacity = elPose.burstRingOpacity;
        }
      } else {
        // Standard articulated stride & body bob animation for all other castes
        const stride = isMoving ? Math.sin(ant.legPhase * 1.45) : Math.sin(t * 2.2 + ant.x * 0.05) * 0.08;
        rig.leftLegs.rotation.y = stride * 0.28;
        rig.rightLegs.rotation.y = -stride * 0.28;
        rig.bodyPivot.position.y = isMoving ? Math.abs(stride) * 1.15 : Math.sin(t * 2.5 + ant.y * 0.04) * 0.35;

        // Mandible snap animation during attacking or digging
        if (ant.state === 'attacking' || ant.state === 'digging') {
          const snapWave = Math.sin(t * 18) * 0.16;
          rig.mandibles.scale.set(1 + snapWave, 1, 1 - snapWave * 0.8);
        } else {
          rig.mandibles.scale.set(1, 1, 1);
        }
      }

      // Hit flash subtle pop scale
      const hitPop = ant.hitFlashTimer > 0 ? 1.1 : 1.0;
      rig.bodyPivot.scale.setScalar(hitPop);

      // Food carry crystal (legacy front crystal hidden for Resource Worker & bespoke combat castes)
      rig.foodCarryMesh.visible =
        !rig.resourceWorker &&
        !rig.soldierRig &&
        !rig.titanRig &&
        !rig.spitterRig &&
        !rig.explosiveLarvaRig &&
        ant.carryingAmount > 0;
      rig.selectionRing.visible = ant.selected;
      if (ant.selected) {
        const ringPulse = 1 + Math.sin(t * 5.2) * 0.04;
        const baseScale =
          ant.caste === 'queen'
            ? 18 * 1.85
            : ant.caste === 'titan'
              ? 18 * 1.85
              : ant.caste === 'spitter' && ant.spitterForm === 'heavy'
                ? 24
                : ant.caste === 'worker' || ant.caste === 'soldier' || ant.caste === 'spitter'
                  ? 21
                  : 18;
        rig.selectionRing.scale.setScalar(baseScale * ringPulse);
      }
    }

    // Remove dead or hidden ant rigs
    for (const [id, rig] of this.antRigs) {
      if (!activeIds.has(id)) {
        this.disposeAntRigOverrides(rig);
        this.scene.remove(rig.root);
        this.antRigs.delete(id);
      }
    }
  }

  private syncEnemies(snap: WorldSyncSnapshot, viewMinX: number, viewMaxX: number, viewMinY: number, viewMaxY: number) {
    const activeIds = this.activeEnemyIds;
    activeIds.clear();
    const t = snap.elapsedTime;
    const castShadow = this.shadowsEnabled;

    for (let i = 0; i < snap.enemies.length; i++) {
      const enemy = snap.enemies[i];
      if (enemy.hp <= 0) continue;
      if (snap.isFogOfWarEnabled && enemy.fogTarget && !enemy.fogTarget.isVisible) {
        continue;
      }

      activeIds.add(enemy.id);
      let rig = this.enemyRigs.get(enemy.id);
      if (!rig || rig.type !== enemy.type) {
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createEnemyRig(enemy.type, castShadow);
        this.enemyRigs.set(enemy.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(enemy.x, 0, enemy.y);

      const inView = enemy.x >= viewMinX && enemy.x <= viewMaxX && enemy.y >= viewMinY && enemy.y <= viewMaxY;
      rig.root.visible = inView;
      if (!inView) continue;

      rig.bodyPivot.rotation.y = simAngleToThreeYaw(enemy.angle);

      const speedSq = enemy.vx * enemy.vx + enemy.vy * enemy.vy;
      const walk = speedSq > 10 ? Math.sin(t * 14 + enemy.x * 0.1) : Math.sin(t * 2.5) * 0.1;
      rig.leftLegs.rotation.y = walk * 0.25;
      rig.rightLegs.rotation.y = -walk * 0.25;

      if (rig.wingsOrAccent && enemy.type === 'mantis_boss') {
        rig.wingsOrAccent.rotation.x = Math.sin(t * 22) * 0.18;
      }

      const telegraphBoost = enemy.isTelegraphing ? 1.12 : enemy.hitFlashTimer > 0 ? 1.08 : 1.0;
      rig.bodyPivot.scale.setScalar(telegraphBoost);
    }

    for (const [id, rig] of this.enemyRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.enemyRigs.delete(id);
      }
    }
  }

  private syncBuildings(snap: WorldSyncSnapshot, viewMinX: number, viewMaxX: number, viewMinY: number, viewMaxY: number) {
    const activeIds = this.activeBuildingIds;
    activeIds.clear();
    const t = snap.elapsedTime;
    const castShadow = this.shadowsEnabled;

    // Pre-pass: index alive buildings & active/inactive Support Bastion link assignments (zero allocations)
    this.buildingById.clear();
    this.supportLinkByTarget.clear();
    for (let i = 0; i < snap.buildings.length; i++) {
      const b = snap.buildings[i];
      if (b.hp <= 0) continue;
      this.buildingById.set(b.id, b);
    }
    for (let i = 0; i < snap.buildings.length; i++) {
      const sb = snap.buildings[i];
      if (sb.type !== 'support_bastion' || sb.hp <= 0) continue;
      const linkedIds = sb.linkedBuildingIds;
      if (!linkedIds || linkedIds.length === 0) continue;

      const sbRig = this.buildingRigs.get(sb.id);
      if (
        sbRig &&
        sb.lastSupportAbsorbTime &&
        sb.lastSupportAbsorbTime > 0 &&
        sbRig.lastSeenSupportAbsorbTime !== sb.lastSupportAbsorbTime
      ) {
        sbRig.lastSeenSupportAbsorbTime = sb.lastSupportAbsorbTime;
        sbRig.supportAbsorbStartTime = t;
      }

      const isActive = !sb.isConstructing && (sb.internalFood || 0) > 0.01;
      const absorbStartTime = sbRig?.supportAbsorbStartTime ?? -999;
      for (let li = 0; li < linkedIds.length; li++) {
        const tid = linkedIds[li];
        if (this.buildingById.has(tid)) {
          this.supportLinkByTarget.set(tid, { bastion: sb, isActive, absorbStartTime });
        }
      }
    }

    for (let i = 0; i < snap.buildings.length; i++) {
      const b = snap.buildings[i];
      if (b.hp <= 0) continue;
      const isPlayerBldg = snap.gameMode === 'waves' || !b.team || b.team === snap.playerTeam;
      if (
        !isPlayerBldg &&
        snap.isFogOfWarEnabled &&
        snap.fogManager.getFogStateAt(b.worldX, b.worldY) === FogState.UNEXPLORED
      ) {
        continue;
      }

      activeIds.add(b.id);
      const bTeam = b.team || snap.playerTeam || 'red';
      let rig = this.buildingRigs.get(b.id);
      if (!rig || rig.type !== b.type || rig.teamColorKey !== bTeam) {
        if (rig) {
          this.disposeBuildingRigOverrides(rig);
          this.scene.remove(rig.root);
        }
        rig = this.models.createBuildingRig(b.type, b.tileWidth, b.tileHeight, bTeam, snap.queenType, castShadow);
        this.buildingRigs.set(b.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(b.worldX, 0, b.worldY);
      const inView = b.worldX >= viewMinX - 80 && b.worldX <= viewMaxX + 80 && b.worldY >= viewMinY - 80 && b.worldY <= viewMaxY + 80;
      rig.root.visible = inView;
      if (!inView) continue;

      rig.selectionRing.visible = snap.selectedBuildingId === b.id;

      // Harvester specialization visual attachments
      if (rig.stealthRing) {
        rig.stealthRing.visible = !b.isConstructing && b.specialization === 'stealth_worker';
        if (rig.stealthRing.visible) rig.stealthRing.rotation.z = t * 1.2;
      }
      if (rig.siphonSpire) {
        rig.siphonSpire.visible = !b.isConstructing && b.specialization === 'passive_siphon';
      }
      if (rig.slowAuraRing && !rig.defenseNest) {
        rig.slowAuraRing.visible = Boolean(b.hasSlowUpgrade);
      }

      // Harvest Nest (Nid de Récolte): 5s staged construction + Standard / Passive Siphon / Stealth Worker variants
      if (rig.harvestNest) {
        const hn = rig.harvestNest;
        const variant: HarvesterVariant =
          b.specialization === 'passive_siphon'
            ? 'passive_siphon'
            : b.specialization === 'stealth_worker'
              ? 'stealth_worker'
              : 'none';

        if (rig.lastHarvesterVariant === undefined) {
          rig.lastHarvesterVariant = variant;
        } else if (rig.lastHarvesterVariant !== variant) {
          if (variant !== 'none' && !b.isConstructing) {
            rig.mutationStartTime = t;
          } else {
            rig.mutationStartTime = undefined;
          }
          rig.lastHarvesterVariant = variant;
        }

        let mutationProgress = 1;
        if (rig.mutationStartTime !== undefined) {
          const mp = (t - rig.mutationStartTime) / HARVESTER_MUTATION_DURATION;
          if (mp >= 1) {
            rig.mutationStartTime = undefined;
            mutationProgress = 1;
          } else {
            mutationProgress = Math.max(0, mp);
          }
        }

        const passiveCycleProgress = (((b.passiveTimer ?? 0) % 4) + 4) % 4 / 4;

        const pose = evaluateHarvesterPose(
          {
            time: t,
            phaseOffset: b.gridX * 1.37 + b.gridY * 0.89,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
            variant,
            mutationProgress,
            passiveCycleProgress,
          },
          this.harvesterPose
        );

        // Stage 1: Foundation, radial stepped ramps & tunnel portals
        hn.foundationGroup.visible = pose.foundationScaleY > 0.002;
        hn.foundationGroup.scale.set(pose.foundationScaleXZ, pose.foundationScaleY, pose.foundationScaleXZ);

        // Stage 2: Front Ant-Mandible Gateway & 4 flanking nectar pods
        hn.podsAndGateGroup.visible = pose.podsAndGateScale > 0.002;
        hn.podsAndGateGroup.scale.setScalar(pose.podsAndGateScale);
        hn.podsAndGateGroup.position.y = pose.podsAndGateOffsetY;

        // Twin front mandible buttresses (gentle idle flex / clamped siphon / furtive stealth peek)
        hn.leftMandiblePivot.rotation.y = -pose.mandibleFlex;
        hn.rightMandiblePivot.rotation.y = pose.mandibleFlex;

        // 4 nectar-sac pods staggered organic / peristaltic pulse
        for (let pi = 0; pi < 4; pi++) {
          const pod = hn.podMeshes[pi];
          const sBase = pi < 2 ? 1.08 : 0.90;
          const pMul = pose.podPulse[pi];
          pod.scale.set(4.5 * sBase * pMul, 6.6 * sBase * (1 + (pMul - 1) * 0.7), 4.5 * sBase * pMul);
        }

        // Stage 3: Carved clay drum & glowing arched clerestory windows
        hn.drumAndWindowsGroup.visible = pose.drumAndWindowsScaleY > 0.002;
        hn.drumAndWindowsGroup.scale.set(
          pose.drumAndWindowsScaleXZ,
          pose.drumAndWindowsScaleY,
          pose.drumAndWindowsScaleXZ
        );
        hn.drumAndWindowsGroup.position.y = pose.drumAndWindowsOffsetY;

        // Stage 4: Segmented forged-chitin carapace dome, rear dorsal cascade & spikes
        hn.domeGroup.visible = pose.domeScaleY > 0.002;
        hn.domeGroup.scale.set(pose.domeScaleXZ, pose.domeScaleY, pose.domeScaleXZ);
        hn.domeGroup.position.y = 19.5 + pose.domeOffsetY;
        hn.domeGroup.rotation.z = pose.domeSwayZ;
        hn.domeGroup.rotation.x = pose.domeSwayX;

        // Stage 5: Jagged 6-pronged royal crown chimney & glowing hearth
        hn.crownGroup.visible = pose.crownScale > 0.002;
        hn.crownGroup.scale.setScalar(pose.crownScale);
        hn.crownGroup.position.y = 33.4 + pose.crownOffsetY;

        // Smooth variant palette crossfade: Warm Amber (Standard) -> Emerald-Gold (Siphon) / Matte Obsidian-Cyan (Stealth)
        const sBlend = pose.armorSiphonBlend;
        const stBlend = pose.armorStealthBlend;
        if (sBlend > 0.001) {
          hn.windowMat.color.copy(HN_WIN_BASE_COLOR).lerp(HN_WIN_SIPHON_COLOR, sBlend);
          hn.windowMat.emissive.copy(HN_WIN_BASE_EMISSIVE).lerp(HN_WIN_SIPHON_EMISSIVE, sBlend);
          hn.podMat.color.copy(HN_POD_BASE_COLOR).lerp(HN_POD_SIPHON_COLOR, sBlend);
          hn.podMat.emissive.copy(HN_POD_BASE_EMISSIVE).lerp(HN_POD_SIPHON_EMISSIVE, sBlend);
          hn.hearthMat.color.copy(HN_HEARTH_BASE_COLOR).lerp(HN_HEARTH_SIPHON_COLOR, sBlend);
          hn.hearthMat.emissive.copy(HN_HEARTH_BASE_EMISSIVE).lerp(HN_HEARTH_SIPHON_EMISSIVE, sBlend);
          hn.armorMat.color.copy(HN_ARMOR_BASE_COLOR).lerp(HN_ARMOR_SIPHON_COLOR, sBlend);
          hn.armorMat.emissive.copy(HN_ARMOR_BASE_EMISSIVE).lerp(HN_ARMOR_SIPHON_EMISSIVE, sBlend);
          hn.clayMat.color.copy(HN_CLAY_BASE_COLOR).lerp(HN_CLAY_SIPHON_COLOR, sBlend);
          hn.armorMat.clearcoat = 0.34;
          hn.armorMat.metalness = 0.62;
        } else if (stBlend > 0.001) {
          hn.windowMat.color.copy(HN_WIN_BASE_COLOR).lerp(HN_WIN_STEALTH_COLOR, stBlend);
          hn.windowMat.emissive.copy(HN_WIN_BASE_EMISSIVE).lerp(HN_WIN_STEALTH_EMISSIVE, stBlend);
          hn.podMat.color.copy(HN_POD_BASE_COLOR).lerp(HN_POD_STEALTH_COLOR, stBlend);
          hn.podMat.emissive.copy(HN_POD_BASE_EMISSIVE).lerp(HN_POD_STEALTH_EMISSIVE, stBlend);
          hn.hearthMat.color.copy(HN_HEARTH_BASE_COLOR).lerp(HN_HEARTH_STEALTH_COLOR, stBlend);
          hn.hearthMat.emissive.copy(HN_HEARTH_BASE_EMISSIVE).lerp(HN_HEARTH_STEALTH_EMISSIVE, stBlend);
          hn.armorMat.color.copy(HN_ARMOR_BASE_COLOR).lerp(HN_ARMOR_STEALTH_COLOR, stBlend);
          hn.armorMat.emissive.copy(HN_ARMOR_BASE_EMISSIVE).lerp(HN_ARMOR_STEALTH_EMISSIVE, stBlend);
          hn.clayMat.color.copy(HN_CLAY_BASE_COLOR).lerp(HN_CLAY_STEALTH_COLOR, stBlend);
          hn.armorMat.clearcoat = 0.34 * (1 - stBlend * 0.82);
          hn.armorMat.metalness = 0.62 * (1 - stBlend * 0.45);
        } else {
          hn.windowMat.color.copy(HN_WIN_BASE_COLOR);
          hn.windowMat.emissive.copy(HN_WIN_BASE_EMISSIVE);
          hn.podMat.color.copy(HN_POD_BASE_COLOR);
          hn.podMat.emissive.copy(HN_POD_BASE_EMISSIVE);
          hn.hearthMat.color.copy(HN_HEARTH_BASE_COLOR);
          hn.hearthMat.emissive.copy(HN_HEARTH_BASE_EMISSIVE);
          hn.armorMat.color.copy(HN_ARMOR_BASE_COLOR);
          hn.armorMat.emissive.copy(HN_ARMOR_BASE_EMISSIVE);
          hn.clayMat.color.copy(HN_CLAY_BASE_COLOR);
          hn.armorMat.clearcoat = 0.34;
          hn.armorMat.metalness = 0.62;
        }

        // Dynamic hearth / window / pod emissive intensity (tuned to avoid ACES white clipping on Siphon/Stealth)
        hn.windowMat.emissiveIntensity = (variant === 'none' ? 1.45 : 1.25) * pose.windowGlow;
        hn.podMat.emissiveIntensity = (variant === 'none' ? 1.38 : 1.22) * pose.podGlow;
        hn.hearthMat.emissiveIntensity = (variant === 'none' ? 1.55 : 1.20) * pose.hearthGlow;

        // --- VARIANT 1: PASSIVE SIPHON ("Nid-Siphon Bio-Extracteur") ---
        const showSiphon = !b.isConstructing && variant === 'passive_siphon' && pose.variantBlend > 0.002;
        hn.siphonChimneyGroup.visible = showSiphon;
        hn.siphonConduitsGroup.visible = showSiphon;
        hn.siphonCocoonGroup.visible = showSiphon;
        if (showSiphon) {
          const vb = pose.variantBlend;
          hn.siphonChimneyGroup.scale.set(
            vb * pose.siphonChimneyScaleXZ,
            vb * pose.siphonChimneyScaleY,
            vb * pose.siphonChimneyScaleXZ
          );
          hn.siphonConduitsGroup.scale.setScalar(vb);
          hn.siphonCocoonGroup.scale.setScalar(vb * pose.siphonCocoonPulse);
          hn.siphonConduitMat.emissiveIntensity = 1.25 * pose.siphonConduitGlow;

          // Rising energy ring traveling up the bio-extractor chimney right before each 4s tick
          const surgeVis = pose.siphonSurgeTravel > 0.01 && pose.siphonSurgeTravel < 0.99;
          hn.siphonSurgeRing.visible = surgeVis;
          if (surgeVis) {
            hn.siphonSurgeRing.position.y = 1.8 + pose.siphonSurgeTravel * 16.8;
            const surgeR = 4.6 + Math.sin(pose.siphonSurgeTravel * Math.PI) * 1.4;
            hn.siphonSurgeRing.scale.set(surgeR, surgeR, 3.2);
            hn.siphonSurgeMat.opacity = Math.sin(pose.siphonSurgeTravel * Math.PI) * 0.85;
          }

          // Expanding emerald-gold spore halo blooming at the apex every 4s
          const haloVis = pose.siphonSporePulse > 0.01;
          hn.siphonSporeHalo.visible = haloVis;
          if (haloVis) {
            const haloScale = 1.85 - pose.siphonSporePulse * 1.05;
            hn.siphonSporeHalo.scale.set(haloScale, 0.8 + pose.siphonSporePulse * 0.5, haloScale);
            hn.siphonSporeHalo.rotation.y = t * 2.4;
            hn.siphonHaloMat.opacity = pose.siphonSporePulse * 0.82;
          }
        } else {
          hn.siphonSurgeRing.visible = false;
          hn.siphonSporeHalo.visible = false;
        }

        // --- VARIANT 2: STEALTH WORKER ("Nid d'Ombre / Terrier Furtif") ---
        const showStealth = !b.isConstructing && variant === 'stealth_worker' && pose.variantBlend > 0.002;
        hn.stealthDomeGroup.visible = showStealth;
        hn.stealthCrownGroup.visible = showStealth;
        hn.stealthGateGroup.visible = showStealth;
        if (showStealth) {
          const vb = pose.variantBlend;
          hn.stealthDomeGroup.scale.setScalar(vb);
          hn.stealthCrownGroup.scale.setScalar(vb);
          hn.stealthGateGroup.scale.setScalar(vb);

          // Furtive stealth hatch cowl lift & subtle peek tilt
          hn.stealthHatchCowl.position.y = 5.2 + pose.stealthHatchLift;
          hn.stealthHatchCowl.rotation.x = -pose.stealthHatchLift * 0.1;

          // Ghostly cyan front tunnel mist veil
          hn.stealthVeilMat.opacity = pose.stealthVeilOpacity * 0.68;
          hn.stealthGroundVeil.rotation.y = t * 0.55;

          // 4 sensory scout antennae scanning twitch
          for (let ai = 0; ai < hn.stealthAntennaPivots.length; ai++) {
            const pivot = hn.stealthAntennaPivots[ai];
            pivot.rotation.x = pose.stealthAntennaTwitch * (ai % 2 === 0 ? 1 : -0.82);
            pivot.rotation.z = Math.sin(t * 1.7 + ai * 1.6) * 0.06;
          }
        }

        // Sweeping translucent cyan camouflage shimmer wave across the stealth carapace
        const showShimmer = showStealth && pose.stealthShimmerOpacity > 0.01;
        hn.stealthShimmerMesh.visible = showShimmer;
        if (showShimmer) {
          hn.stealthShimmerMesh.position.y = pose.stealthShimmerY;
          const hNorm = Math.max(0, Math.min(1, (pose.stealthShimmerY - 2.4) / 35.6));
          const rBand = 22.8 - hNorm * 13.5;
          hn.stealthShimmerMesh.scale.set(rBand, 1.0, rBand);
          hn.stealthShimmerMesh.rotation.y = t * 1.4;
          hn.stealthShimmerMat.opacity = pose.stealthShimmerOpacity * 0.58;
        }

        // --- SPECIALIZATION MUTATION BURST RING (~1.1s morph VFX) ---
        const showMutation = !b.isConstructing && pose.mutationFlash > 0.01;
        hn.mutationRing.visible = showMutation;
        if (showMutation) {
          hn.mutationRingMat.color.copy(
            variant === 'passive_siphon' ? HN_MUTATION_SIPHON_COLOR : HN_MUTATION_STEALTH_COLOR
          );
          hn.mutationRingMat.opacity = pose.mutationFlash * 0.85;
          const mScale = 32 * pose.mutationRingScale;
          hn.mutationRing.scale.set(mScale, mScale, 4.5);
          hn.mutationRing.position.y = 10 + (1 - pose.mutationFlash) * 18;
          hn.mutationRing.rotation.z = t * 3.2;
        }

        // Bio-weaving rising construction scanner ring & ground sigil
        hn.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (hn.constructRing.visible) {
          hn.constructRing.position.y = pose.constructRingY;
          const rScale = 24.5 * pose.constructRingScale;
          hn.constructRing.scale.set(rScale, rScale, 4.0);
          hn.constructRing.rotation.z = t * 2.2;
          hn.constructRingMat.opacity = pose.constructRingOpacity;
        }
        hn.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (hn.groundRing.visible) {
          hn.groundRing.rotation.y = -t * 1.1;
          hn.groundRingMat.opacity = pose.groundRingOpacity;
        }
      } else if (rig.supportBastion) {
        // Support Bastion ("Bâtiment de Soutien"): 5-stage build, active/dry fuel glow, damage-absorb & upgrade
        const sbRig = rig.supportBastion;
        if (
          b.lastSupportAbsorbTime &&
          b.lastSupportAbsorbTime > 0 &&
          rig.lastSeenSupportAbsorbTime !== b.lastSupportAbsorbTime
        ) {
          rig.lastSeenSupportAbsorbTime = b.lastSupportAbsorbTime;
          rig.supportAbsorbStartTime = t;
        }
        const absorbElapsed =
          rig.supportAbsorbStartTime !== undefined ? t - rig.supportAbsorbStartTime : -1;
        const hasFuel = (b.internalFood || 0) > 0.01;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);

        const sbPose = evaluateSupportBastionPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.43 + b.gridY * 2.17,
            hasFuel,
            isUpgrading,
            absorbElapsed,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.supportBastionPose
        );

        // 5-stage progressive construction transforms
        sbRig.baseDrumGroup.scale.set(sbPose.baseDrumScaleXZ, sbPose.baseDrumScaleY, sbPose.baseDrumScaleXZ);

        sbRig.nozzlesGroup.visible = sbPose.nozzlesScale > 0.005;
        if (sbRig.nozzlesGroup.visible) {
          sbRig.nozzlesGroup.scale.setScalar(sbPose.nozzlesScale);
          sbRig.nozzlesGroup.position.y = sbPose.nozzlesOffsetY;
        }

        sbRig.domeGroup.visible = sbPose.domeScaleY > 0.005;
        if (sbRig.domeGroup.visible) {
          sbRig.domeGroup.scale.set(
            sbPose.domeScaleXZ * sbPose.domeBreathScale,
            sbPose.domeScaleY * sbPose.domeBreathScale,
            sbPose.domeScaleXZ * sbPose.domeBreathScale
          );
          sbRig.domeGroup.position.y = 17.6 + sbPose.domeOffsetY;
        }

        sbRig.clawsGroup.visible = sbPose.clawsScale > 0.005;
        if (sbRig.clawsGroup.visible) {
          sbRig.clawsGroup.scale.setScalar(sbPose.clawsScale);
        }

        sbRig.crystalPivot.visible = sbPose.crystalScale > 0.005;
        if (sbRig.crystalPivot.visible) {
          sbRig.crystalPivot.scale.setScalar(sbPose.crystalScale * sbPose.crystalPulseScale);
          sbRig.crystalPivot.position.y = 35.6 + sbPose.crystalOffsetY;
          sbRig.crystalPivot.rotation.y = sbPose.crystalSpinY;
        }

        // Active golden-amber vs dull/terne dry fuel color & gloss transition
        const af = sbPose.activeFactor;
        sbRig.crystalMat.color.copy(SB_CRYSTAL_DRY_COLOR).lerp(SB_CRYSTAL_ACTIVE_COLOR, af);
        sbRig.crystalMat.emissive.copy(SB_CRYSTAL_DRY_EMISSIVE).lerp(SB_CRYSTAL_ACTIVE_EMISSIVE, af);
        sbRig.crystalMat.emissiveIntensity = sbPose.crystalGlowIntensity * 0.82;
        sbRig.crystalMat.roughness = 0.72 - af * 0.6;

        sbRig.grilleMat.color.copy(SB_GRILLE_DRY_COLOR).lerp(SB_GRILLE_ACTIVE_COLOR, af);
        sbRig.grilleMat.emissive.copy(SB_GRILLE_DRY_EMISSIVE).lerp(SB_GRILLE_ACTIVE_EMISSIVE, af);
        sbRig.grilleMat.emissiveIntensity = sbPose.grilleGlowIntensity;

        sbRig.resinMat.color.copy(SB_RESIN_DRY_COLOR).lerp(SB_RESIN_ACTIVE_COLOR, af);
        sbRig.resinMat.emissive.copy(SB_RESIN_DRY_EMISSIVE).lerp(SB_RESIN_ACTIVE_EMISSIVE, af);
        sbRig.resinMat.emissiveIntensity = sbPose.resinGlowIntensity;
        sbRig.resinMat.roughness = 0.82 - af * 0.66;
        sbRig.resinMat.clearcoat = 0.08 + af * 0.78;

        // Damage-absorption ("Soutien") expanding golden shield dome & shockwave ring
        const showAbsorb = sbPose.absorbWaveOpacity > 0.01;
        sbRig.absorbDomeMesh.visible = showAbsorb;
        sbRig.absorbRingMesh.visible = showAbsorb;
        if (showAbsorb) {
          sbRig.absorbMat.opacity = sbPose.absorbWaveOpacity * 0.72;
          const ws = sbPose.absorbWaveScale;
          sbRig.absorbDomeMesh.scale.set(27 * (0.9 + ws * 0.22), 25 * (0.9 + ws * 0.22), 27 * (0.9 + ws * 0.22));
          sbRig.absorbRingMesh.scale.set(26 * ws, 26 * ws, 4.2);
          sbRig.absorbRingMesh.position.y = 12 + ws * 8;
        }

        // Upgrading calibration forge rings
        const showUpgrade = sbPose.upgradeRingOpacity > 0.01;
        sbRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          sbRig.upgradeRingA.position.y = sbPose.upgradeRingY;
          sbRig.upgradeRingA.rotation.z = sbPose.upgradeRingSpin;
          sbRig.upgradeRingB.rotation.z = -sbPose.upgradeRingSpin * 0.75;
          sbRig.upgradeRingMat.opacity = sbPose.upgradeRingOpacity;
        }

        // Progressive 5-stage construction rings
        sbRig.constructRing.visible = sbPose.constructRingOpacity > 0.01;
        if (sbRig.constructRing.visible) {
          sbRig.constructRing.position.y = sbPose.constructRingY;
          const rScale = 25.5 * sbPose.constructRingScale;
          sbRig.constructRing.scale.set(rScale, rScale, 3.8);
          sbRig.constructRing.rotation.z = t * 2.3;
          sbRig.constructRingMat.opacity = sbPose.constructRingOpacity;
        }
        sbRig.groundRing.visible = sbPose.groundRingOpacity > 0.01;
        if (sbRig.groundRing.visible) {
          sbRig.groundRing.rotation.y = -t * 1.1;
          sbRig.groundRingMat.opacity = sbPose.groundRingOpacity;
        }
      } else if (rig.storageDepot) {
        // Storage Facility ("Grenier de Stockage"): 5-stage build, organic breathing nectar bladders, swaying pulley crane & upgrades
        const sdRig = rig.storageDepot;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);
        const sdPose = evaluateStorageDepotPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.31 + b.gridY * 1.87,
            fillRatio: Math.min(1, Math.max(0.25, ((b.storageTierLevel || 0) + 1) / 8)),
            isUpkeepPaused: Boolean(b.storageUpkeepPaused),
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.storageDepotPose
        );

        sdRig.foundationGroup.scale.set(
          sdPose.foundationScaleXZ,
          sdPose.foundationScaleY,
          sdPose.foundationScaleXZ
        );

        sdRig.silosGroup.visible = sdPose.silosScaleY > 0.005;
        if (sdRig.silosGroup.visible) {
          sdRig.silosGroup.scale.set(
            sdPose.silosScaleXZ * sdPose.siloBreathXZ,
            sdPose.silosScaleY,
            sdPose.silosScaleXZ * sdPose.siloBreathXZ
          );
          sdRig.silosGroup.position.y = sdPose.silosOffsetY;
        }

        sdRig.sacsGroup.visible = sdPose.sacsScale > 0.005;
        if (sdRig.sacsGroup.visible) {
          sdRig.sacsGroup.scale.setScalar(sdPose.sacsScale);
          for (let si = 0; si < 3; si++) {
            sdRig.sacPivots[si].scale.set(
              sdPose.sacBreathXZ[si],
              sdPose.sacBreathY[si],
              sdPose.sacBreathXZ[si]
            );
          }
        }

        sdRig.crownGroup.visible = sdPose.crownScaleY > 0.005;
        if (sdRig.crownGroup.visible) {
          sdRig.crownGroup.scale.set(sdPose.crownScaleXZ, sdPose.crownScaleY, sdPose.crownScaleXZ);
          sdRig.crownGroup.position.y = 26.8 + sdPose.crownOffsetY + sdPose.crownHeaveY;
          sdRig.crownGroup.rotation.z = sdPose.crownTiltZ;
        }

        sdRig.leftClawPivot.rotation.z = sdPose.mandibleFlex;
        sdRig.rightClawPivot.rotation.z = -sdPose.mandibleFlex;

        sdRig.craneGroup.visible = sdPose.craneScale > 0.005;
        if (sdRig.craneGroup.visible) {
          sdRig.craneGroup.scale.setScalar(sdPose.craneScale);
          sdRig.craneBoomPivot.rotation.z = sdPose.craneSwayZ;
          sdRig.bucketPivot.rotation.set(sdPose.bucketSwingX, 0, sdPose.bucketSwingZ);
          sdRig.bucketPivot.position.y = 6.0 + sdPose.bucketBobY;
        }

        sdRig.nectarMat.emissiveIntensity = sdPose.nectarGlowIntensity;

        const showUpgrade = sdPose.upgradeRingOpacity > 0.01;
        sdRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          sdRig.upgradeRingA.position.y = sdPose.upgradeRingY;
          sdRig.upgradeRingA.rotation.z = sdPose.upgradeRingSpin;
          sdRig.upgradeRingB.rotation.z = -sdPose.upgradeRingSpin * 0.78;
          sdRig.upgradeRingMat.opacity = sdPose.upgradeRingOpacity;
        }

        sdRig.constructRing.visible = sdPose.constructRingOpacity > 0.01;
        if (sdRig.constructRing.visible) {
          sdRig.constructRing.position.y = sdPose.constructRingY;
          const rScale = 26.0 * sdPose.constructRingScale;
          sdRig.constructRing.scale.set(rScale, rScale, 3.8);
          sdRig.constructRing.rotation.z = t * 2.2;
          sdRig.constructRingMat.opacity = sdPose.constructRingOpacity;
        }
        sdRig.groundRing.visible = sdPose.groundRingOpacity > 0.01;
        if (sdRig.groundRing.visible) {
          sdRig.groundRing.rotation.y = -t * 1.1;
          sdRig.groundRingMat.opacity = sdPose.groundRingOpacity;
        }
      } else if (rig.soldierChamber) {
        // Soldier Barracks ("Bâtiment des Soldats 1x1"): 5-stage build, martial breathing, front mandibles & incubating Soldier Egg
        const scRig = rig.soldierChamber;
        if (
          b.lastUnitHatchTime &&
          b.lastUnitHatchTime > 0 &&
          rig.lastSeenUnitHatchTime !== b.lastUnitHatchTime
        ) {
          rig.lastSeenUnitHatchTime = b.lastUnitHatchTime;
          rig.unitHatchStartTime = t;
        }
        const hatchElapsed =
          rig.unitHatchStartTime !== undefined ? t - rig.unitHatchStartTime : -1;

        const targetCap = b.targetUnitCapacity || 1;
        const aliveUnits = b.spawnedUnitIds ? b.spawnedUnitIds.length : 0;
        const respawnTimer = b.unitRespawnTimer || 0;
        const isProducing = !b.isConstructing && aliveUnits < targetCap && respawnTimer > 0.001;
        const productionProgress = isProducing
          ? Math.min(1, respawnTimer / SOLDIER_RESPAWN_DURATION)
          : 0;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);

        const scPose = evaluateSoldierChamberPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.53 + b.gridY * 2.09,
            isProducing,
            productionProgress,
            hatchElapsed,
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.soldierChamberPose
        );

        scRig.foundationGroup.scale.set(
          scPose.foundationScaleXZ,
          scPose.foundationScaleY,
          scPose.foundationScaleXZ
        );

        scRig.drumGroup.visible = scPose.drumScaleY > 0.005;
        if (scRig.drumGroup.visible) {
          scRig.drumGroup.scale.set(scPose.drumScaleXZ, scPose.drumScaleY, scPose.drumScaleXZ);
        }

        scRig.domeGroup.visible = scPose.domeScaleY > 0.005;
        if (scRig.domeGroup.visible) {
          scRig.domeGroup.scale.set(
            scPose.domeScaleXZ * scPose.domeBreathXZ,
            scPose.domeScaleY * scPose.domeBreathY,
            scPose.domeScaleXZ * scPose.domeBreathXZ
          );
          scRig.domeGroup.position.y = 21.8 + scPose.domeOffsetY + scPose.domeHeaveY;
        }

        scRig.hornsGroup.visible = scPose.hornsScale > 0.005;
        if (scRig.hornsGroup.visible) {
          scRig.hornsGroup.scale.setScalar(scPose.hornsScale);
        }

        scRig.portalGroup.visible = scPose.portalScale > 0.005;
        if (scRig.portalGroup.visible) {
          scRig.portalGroup.scale.setScalar(scPose.portalScale);
          scRig.browPivot.position.y = 12.6 + scPose.browHeaveY;
          scRig.browPivot.rotation.x = scPose.browPitchX;
          scRig.fangsGroup.rotation.x = scPose.fangFlex;
          scRig.leftMandiblePivot.rotation.y = -scPose.mandibleSpread;
          scRig.rightMandiblePivot.rotation.y = scPose.mandibleSpread;
        }

        scRig.eyeMat.emissiveIntensity = scPose.eyeGlowIntensity;

        // Incubating Soldier Egg Cradle right beside the front gateway
        const showCradle = scPose.eggVisible || scPose.hatchFlashOpacity > 0.01;
        scRig.eggCradleGroup.visible = showCradle;
        if (showCradle) {
          scRig.eggPivot.visible = scPose.eggVisible;
          if (scPose.eggVisible) {
            scRig.eggPivot.scale.set(scPose.eggScaleXZ, scPose.eggScaleY, scPose.eggScaleXZ);
            scRig.eggPivot.rotation.set(scPose.eggWobbleX, 0, scPose.eggWobbleZ);
            scRig.eggMat.emissiveIntensity = scPose.eggGlowIntensity;
          }

          scRig.eggRingMesh.visible = scPose.eggRingOpacity > 0.01;
          if (scRig.eggRingMesh.visible) {
            const rs = 11.5 * scPose.eggRingScale;
            scRig.eggRingMesh.scale.set(rs, 1, rs);
            scRig.eggRingMesh.rotation.y = t * 1.8;
            scRig.eggRingMat.opacity = scPose.eggRingOpacity;
          }

          scRig.hatchFlashMesh.visible = scPose.hatchFlashOpacity > 0.01;
          if (scRig.hatchFlashMesh.visible) {
            const hs = scPose.hatchFlashScale;
            scRig.hatchFlashMesh.scale.set(9.5 * hs, 10.5 * hs, 9.5 * hs);
            scRig.hatchFlashMat.opacity = scPose.hatchFlashOpacity;
          }
        }

        const showUpgrade = scPose.upgradeRingOpacity > 0.01;
        scRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          scRig.upgradeRingA.position.y = scPose.upgradeRingY;
          scRig.upgradeRingA.rotation.z = scPose.upgradeRingSpin;
          scRig.upgradeRingB.rotation.z = -scPose.upgradeRingSpin * 0.78;
          scRig.upgradeRingMat.opacity = scPose.upgradeRingOpacity;
        }

        scRig.constructRing.visible = scPose.constructRingOpacity > 0.01;
        if (scRig.constructRing.visible) {
          scRig.constructRing.position.y = scPose.constructRingY;
          const rScale = 25.0 * scPose.constructRingScale;
          scRig.constructRing.scale.set(rScale, rScale, 3.8);
          scRig.constructRing.rotation.z = t * 2.2;
          scRig.constructRingMat.opacity = scPose.constructRingOpacity;
        }
        scRig.groundRing.visible = scPose.groundRingOpacity > 0.01;
        if (scRig.groundRing.visible) {
          scRig.groundRing.rotation.y = -t * 1.1;
          scRig.groundRingMat.opacity = scPose.groundRingOpacity;
        }
      } else if (rig.spitterDen) {
        // Spitter Hatchery ("Bâtiment des Cracheurs 2x1"): 5-stage build, toxic breathing, acid vats, chimney fumes & incubating Acid Egg
        const sdRig = rig.spitterDen;
        if (
          b.lastUnitHatchTime &&
          b.lastUnitHatchTime > 0 &&
          rig.lastSeenUnitHatchTime !== b.lastUnitHatchTime
        ) {
          rig.lastSeenUnitHatchTime = b.lastUnitHatchTime;
          rig.unitHatchStartTime = t;
        }
        const hatchElapsed =
          rig.unitHatchStartTime !== undefined ? t - rig.unitHatchStartTime : -1;

        const targetCap = b.targetUnitCapacity || 1;
        const aliveUnits = b.spawnedUnitIds ? b.spawnedUnitIds.length : 0;
        const respawnTimer = b.unitRespawnTimer || 0;
        const isProducing = !b.isConstructing && aliveUnits < targetCap && respawnTimer > 0.001;
        const productionProgress = isProducing
          ? Math.min(1, respawnTimer / SPITTER_RESPAWN_DURATION)
          : 0;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);

        const pose = evaluateSpitterDenPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.47 + b.gridY * 2.23,
            isProducing,
            productionProgress,
            hatchElapsed,
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.spitterDenPose
        );

        sdRig.foundationGroup.scale.set(
          pose.foundationScaleXZ,
          pose.foundationScaleY,
          pose.foundationScaleXZ
        );

        sdRig.bodyGroup.visible = pose.bodyScaleY > 0.005;
        if (sdRig.bodyGroup.visible) {
          sdRig.bodyGroup.scale.set(pose.bodyScaleXZ, pose.bodyScaleY, pose.bodyScaleXZ);
        }

        sdRig.vatsGroup.visible = pose.vatsScale > 0.005;
        if (sdRig.vatsGroup.visible) {
          sdRig.vatsGroup.scale.setScalar(pose.vatsScale);
          for (let vi = 0; vi < 4; vi++) {
            const vp = pose.vatPulse[vi];
            sdRig.vatPivots[vi].scale.set(vp, 1 + (vp - 1) * 0.7, vp);
          }
        }

        sdRig.domeGroup.visible = pose.domeScaleY > 0.005;
        if (sdRig.domeGroup.visible) {
          sdRig.domeGroup.scale.set(
            pose.domeScaleXZ * pose.domeBreathXZ,
            pose.domeScaleY * pose.domeBreathY,
            pose.domeScaleXZ * pose.domeBreathXZ
          );
          sdRig.domeGroup.position.y = 22.0 + pose.domeOffsetY + pose.domeHeaveY;
        }

        sdRig.rearBackGroup.visible = pose.domeScaleY > 0.005;
        if (sdRig.rearBackGroup.visible) {
          sdRig.rearBackGroup.scale.set(pose.domeScaleXZ, pose.domeScaleY, pose.domeScaleXZ);
          sdRig.rearBackGroup.position.y = 20.5 + pose.domeOffsetY + pose.rearBackHeaveY;
        }

        // Two staggered rising toxic steam puffs from the apex chimney
        for (let si = 0; si < 2; si++) {
          const puff = sdRig.steamPuffs[si];
          const pMat = sdRig.steamMats[si];
          const op = pose.steamOpacity[si];
          puff.visible = op > 0.02 && sdRig.domeGroup.visible;
          if (puff.visible) {
            puff.position.y = 24.5 + pose.steamRiseY[si];
            const ss = pose.steamScale[si];
            puff.scale.set(4.2 * ss, 3.4 * ss, 4.2 * ss);
            pMat.opacity = op;
          }
        }

        sdRig.portalGroup.visible = pose.portalAndHornsScale > 0.005;
        if (sdRig.portalGroup.visible) {
          sdRig.portalGroup.scale.setScalar(pose.portalAndHornsScale);
          sdRig.browPivot.rotation.z = pose.browPitchX;
          sdRig.leftMandiblePivot.rotation.y = -pose.mandibleSpread;
          sdRig.rightMandiblePivot.rotation.y = pose.mandibleSpread;
        }

        sdRig.acidMat.emissiveIntensity = pose.acidGlowIntensity;
        sdRig.eyeMat.emissiveIntensity = pose.acidGlowIntensity * 1.25;

        // Incubating Acid Spitter Egg beside the front entrance
        const showCradle = pose.eggVisible || pose.hatchFlashOpacity > 0.01;
        sdRig.eggCradleGroup.visible = showCradle;
        if (showCradle) {
          sdRig.eggPivot.visible = pose.eggVisible;
          if (pose.eggVisible) {
            sdRig.eggPivot.scale.set(pose.eggScaleXZ, pose.eggScaleY, pose.eggScaleXZ);
            sdRig.eggPivot.rotation.set(pose.eggWobbleX, 0, pose.eggWobbleZ);
            sdRig.eggMat.emissiveIntensity = pose.eggGlowIntensity;
          }

          sdRig.eggRingMesh.visible = pose.eggRingOpacity > 0.01;
          if (sdRig.eggRingMesh.visible) {
            const rs = 11.8 * pose.eggRingScale;
            sdRig.eggRingMesh.scale.set(rs, 1, rs);
            sdRig.eggRingMesh.rotation.y = t * 1.8;
            sdRig.eggRingMat.opacity = pose.eggRingOpacity;
          }

          sdRig.hatchFlashMesh.visible = pose.hatchFlashOpacity > 0.01;
          if (sdRig.hatchFlashMesh.visible) {
            const hs = pose.hatchFlashScale;
            sdRig.hatchFlashMesh.scale.set(9.5 * hs, 10.5 * hs, 9.5 * hs);
            sdRig.hatchFlashMat.opacity = pose.hatchFlashOpacity;
          }
        }

        const showUpgrade = pose.upgradeRingOpacity > 0.01;
        sdRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          sdRig.upgradeRingA.position.y = pose.upgradeRingY;
          sdRig.upgradeRingB.position.y = 22.0 + Math.sin(t * 2.8) * 3.0;
          sdRig.upgradeRingMat.opacity = pose.upgradeRingOpacity * 0.65;
        }

        sdRig.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (sdRig.constructRing.visible) {
          sdRig.constructRing.position.y = pose.constructRingY;
          sdRig.constructRing.scale.set(
            48.0 * pose.constructRingScale,
            1,
            28.0 * pose.constructRingScale
          );
          sdRig.constructRingMat.opacity = pose.constructRingOpacity * 0.55;
        }
        sdRig.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (sdRig.groundRing.visible) {
          sdRig.groundRingMat.opacity = pose.groundRingOpacity * 0.5;
        }
      } else if (rig.mucusDiffuser) {
        // Mucus Diffuser ("Bâtiment Diffuseur de Mucus"): 5-stage build, pressurized golden vats, 6 radial vapor nozzles
        const mdRig = rig.mucusDiffuser;
        const pose = evaluateMucusDiffuserPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.63 + b.gridY * 2.11,
            isActive: !b.isConstructing && b.hp > 0,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.mucusDiffuserPose
        );

        mdRig.foundationGroup.scale.set(
          pose.foundationScaleXZ,
          pose.foundationScaleY,
          pose.foundationScaleXZ
        );

        mdRig.vatsGroup.visible = pose.vatsScale > 0.005;
        if (mdRig.vatsGroup.visible) {
          mdRig.vatsGroup.scale.setScalar(pose.vatsScale);
          for (let vi = 0; vi < mdRig.vatPivots.length; vi++) {
            const p = pose.vatPulse[vi % 6];
            mdRig.vatPivots[vi].scale.set(p, 1 + (p - 1) * 0.65, p);
          }
        }

        mdRig.domeGroup.visible = pose.domeScaleY > 0.005;
        if (mdRig.domeGroup.visible) {
          mdRig.domeGroup.scale.set(
            pose.domeScaleXZ * pose.domeBreathXZ,
            pose.domeScaleY * pose.domeBreathY,
            pose.domeScaleXZ * pose.domeBreathXZ
          );
          mdRig.domeGroup.position.y = 20.5 + pose.domeOffsetY + pose.domeHeaveY;
        }

        mdRig.nozzlesGroup.visible = pose.nozzlesScale > 0.005;
        if (mdRig.nozzlesGroup.visible) {
          mdRig.nozzlesGroup.scale.setScalar(pose.nozzlesScale);
          mdRig.nozzlesGroup.position.y = 29.5 + pose.domeHeaveY * 0.75;
          for (let di = 0; di < mdRig.droolMeshes.length; di++) {
            mdRig.droolMeshes[di].scale.set(0.95, 2.8 * pose.droolStretchY, 0.95);
          }
          for (let pi = 0; pi < mdRig.nozzlePuffs.length; pi++) {
            const puff = mdRig.nozzlePuffs[pi];
            const op = pose.nozzlePuffOpacity[puff.slot];
            puff.mesh.visible = op > 0.02;
            if (puff.mesh.visible) {
              const dist = pose.nozzlePuffDist[puff.slot];
              const sc = pose.nozzlePuffScale[puff.slot];
              puff.mesh.position.set(19.0 + dist * 0.94, 3.6 + dist * 0.32, 0);
              puff.mesh.scale.set(3.2 * sc, 2.6 * sc, 3.2 * sc);
              puff.mat.opacity = op;
            }
          }
        }

        mdRig.crownSteamMesh.visible = pose.crownSteamOpacity > 0.02 && mdRig.domeGroup.visible;
        if (mdRig.crownSteamMesh.visible) {
          mdRig.crownSteamMesh.position.y = 26.0 + pose.crownSteamRiseY;
          const cs = pose.crownSteamScale;
          mdRig.crownSteamMesh.scale.set(4.2 * cs, 3.4 * cs, 4.2 * cs);
          mdRig.crownSteamMat.opacity = pose.crownSteamOpacity;
        }

        mdRig.portalGroup.visible = pose.portalScale > 0.005;
        if (mdRig.portalGroup.visible) {
          mdRig.portalGroup.scale.setScalar(pose.portalScale);
        }

        mdRig.mucusMat.emissiveIntensity = pose.mucusGlowIntensity;

        mdRig.auraRing.visible = pose.auraRingOpacity > 0.01;
        if (mdRig.auraRing.visible) {
          const as = 28.0 * pose.auraRingScale;
          mdRig.auraRing.scale.set(as, 1, as);
          mdRig.auraRingMat.opacity = pose.auraRingOpacity;
        }

        mdRig.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (mdRig.constructRing.visible) {
          mdRig.constructRing.position.y = pose.constructRingY;
          const cs = 28.0 * pose.constructRingScale;
          mdRig.constructRing.scale.set(cs, 1, cs);
          mdRig.constructRingMat.opacity = pose.constructRingOpacity * 0.55;
        }

        mdRig.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (mdRig.groundRing.visible) {
          mdRig.groundRingMat.opacity = pose.groundRingOpacity * 0.5;
        }
      } else if (rig.titanChamber) {
        // Titan Fortress 2x2 ("Bâtiment des Titans 2x2"): 5-stage citadel build, 4 molten crucibles, Titan chrysalis & embers
        const tcRig = rig.titanChamber;
        const hatchTime = b.lastUnitHatchTime ?? -1;
        if (hatchTime > 0 && rig.lastSeenUnitHatchTime !== hatchTime) {
          rig.lastSeenUnitHatchTime = hatchTime;
          rig.unitHatchStartTime = t;
        }
        const hatchElapsed =
          rig.unitHatchStartTime !== undefined ? t - rig.unitHatchStartTime : -1;

        const isProducingTitan = Boolean(!b.isConstructing && b.isProducingTitan);
        const prodDur = b.titanProductionDuration || 15.0;
        const productionProgress = isProducingTitan
          ? Math.min(1, Math.max(0, 1 - (b.titanProductionTimer || 0) / prodDur))
          : 0;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);

        const pose = evaluateTitanChamberPose(
          {
            elapsedTime: t,
            seedOffset: b.gridX * 1.19 + b.gridY * 1.73,
            isProducingTitan,
            productionProgress,
            hatchElapsed,
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.titanChamberPose
        );

        tcRig.foundationGroup.scale.set(
          pose.foundationScaleXZ,
          pose.foundationScaleY,
          pose.foundationScaleXZ
        );

        tcRig.bastionsGroup.visible = pose.bastionsScale > 0.005;
        if (tcRig.bastionsGroup.visible) {
          tcRig.bastionsGroup.scale.setScalar(pose.bastionsScale);
          for (let ci = 0; ci < 4; ci++) {
            const cp = pose.cruciblePulse[ci];
            tcRig.cruciblePivots[ci].scale.set(cp, 1 + (cp - 1) * 0.7, cp);
          }
        }

        tcRig.drumGroup.visible = pose.drumScaleY > 0.005;
        if (tcRig.drumGroup.visible) {
          tcRig.drumGroup.scale.set(pose.drumScaleXZ, pose.drumScaleY, pose.drumScaleXZ);
        }

        tcRig.domeGroup.visible = pose.domeScaleY > 0.005;
        if (tcRig.domeGroup.visible) {
          tcRig.domeGroup.scale.set(
            pose.domeScaleXZ * pose.domeBreathXZ,
            pose.domeScaleY * pose.domeBreathY,
            pose.domeScaleXZ * pose.domeBreathXZ
          );
          tcRig.domeGroup.position.y = 32.5 + pose.domeOffsetY + pose.domeHeaveY;
        }

        for (let ei = 0; ei < 2; ei++) {
          const puff = tcRig.emberPuffs[ei];
          const pMat = tcRig.emberMats[ei];
          const op = pose.emberOpacity[ei];
          puff.visible = op > 0.02 && tcRig.domeGroup.visible;
          if (puff.visible) {
            puff.position.y = 37.0 + pose.emberRiseY[ei];
            const es = pose.emberScale[ei];
            puff.scale.set(6.2 * es, 4.8 * es, 6.2 * es);
            pMat.opacity = op;
          }
        }

        tcRig.portalGroup.visible = pose.portalScale > 0.005;
        if (tcRig.portalGroup.visible) {
          tcRig.portalGroup.scale.setScalar(pose.portalScale);
          tcRig.browPivot.rotation.z = pose.browPitchZ;
          tcRig.leftMandiblePivot.rotation.y = -pose.mandibleSpread;
          tcRig.rightMandiblePivot.rotation.y = pose.mandibleSpread;
        }

        tcRig.furnaceMat.emissiveIntensity = pose.furnaceGlowIntensity;
        tcRig.eyeMat.emissiveIntensity = pose.furnaceGlowIntensity * 1.15;

        // Titan Incubation Chrysalis Orb beside the giant front war gateway
        tcRig.incubationGroup.visible = pose.incubationOrbVisible;
        if (tcRig.incubationGroup.visible) {
          const os = pose.incubationOrbScale;
          tcRig.incubationOrb.scale.set(8.2 * os, 11.4 * os, 8.2 * os);
          tcRig.incubationOrb.rotation.y = t * 1.1;
          const rs = 16.5 * pose.incubationRingScale;
          tcRig.incubationRing.scale.set(rs, 1, rs);
          tcRig.incubationRing.rotation.y = t * 1.6;
          tcRig.incubationRingMat.opacity = pose.incubationRingOpacity;
        }

        tcRig.hatchFlashMesh.visible = pose.hatchFlashOpacity > 0.01;
        if (tcRig.hatchFlashMesh.visible) {
          const hs = pose.hatchFlashScale;
          tcRig.hatchFlashMesh.scale.set(18.0 * hs, 20.0 * hs, 18.0 * hs);
          tcRig.hatchFlashMat.opacity = pose.hatchFlashOpacity;
        }

        const showUpgrade = pose.upgradeRingOpacity > 0.01;
        tcRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          tcRig.upgradeRingA.position.y = pose.upgradeRingY;
          tcRig.upgradeRingA.rotation.y = t * 1.1;
          tcRig.upgradeRingB.position.y = 32.0 + Math.sin(t * 2.6) * 4.0;
          tcRig.upgradeRingMat.opacity = pose.upgradeRingOpacity * 0.65;
        }

        tcRig.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (tcRig.constructRing.visible) {
          tcRig.constructRing.position.y = pose.constructRingY;
          const cs = 54.0 * pose.constructRingScale;
          tcRig.constructRing.scale.set(cs, 1, cs);
          tcRig.constructRingMat.opacity = pose.constructRingOpacity * 0.55;
        }

        tcRig.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (tcRig.groundRing.visible) {
          tcRig.groundRingMat.opacity = pose.groundRingOpacity * 0.5;
        }
      } else if (rig.defenseNest) {
        // Defense Nest ("Nid de Défense", 1x1): 5-stage build, pulsing golden egg bays, chimney mist, larva hatch burst & XZ slow aura
        const dnRig = rig.defenseNest;
        const seedOffset = b.gridX * 1.43 + b.gridY * 2.19;
        if (
          b.lastUnitHatchTime &&
          b.lastUnitHatchTime > 0 &&
          rig.lastSeenUnitHatchTime !== b.lastUnitHatchTime
        ) {
          rig.lastSeenUnitHatchTime = b.lastUnitHatchTime;
          rig.unitHatchStartTime = t;
        }
        const hatchElapsed =
          rig.unitHatchStartTime !== undefined ? t - rig.unitHatchStartTime : -1;
        const guardCount = b.spawnedUnitIds ? b.spawnedUnitIds.length : 0;
        const maxGuards = 2 + (b.defenseGuardLevel || 0);
        const spawnProgress =
          b.spawnInterval && b.spawnInterval > 0
            ? Math.min(1, Math.max(0, (b.spawnTimer || 0) / b.spawnInterval))
            : 0;
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);

        const pose = evaluateDefenseNestPose(
          {
            elapsedTime: t,
            seedOffset,
            guardCount,
            maxGuards,
            spawnProgress,
            hatchElapsed,
            hasSlowUpgrade: Boolean(b.hasSlowUpgrade),
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
          },
          this.defenseNestPose
        );

        dnRig.foundationGroup.scale.set(
          pose.foundationScaleXZ,
          pose.foundationScaleY,
          pose.foundationScaleXZ
        );

        dnRig.vatsGroup.visible = pose.vatsScale > 0.005;
        if (dnRig.vatsGroup.visible) {
          dnRig.vatsGroup.scale.setScalar(pose.vatsScale);
        }

        dnRig.drumGroup.visible = pose.drumScaleY > 0.005;
        if (dnRig.drumGroup.visible) {
          dnRig.drumGroup.scale.set(pose.drumScaleXZ, pose.drumScaleY, pose.drumScaleXZ);
          for (let si = 0; si < dnRig.sacPivots.length; si++) {
            const sp = dnRig.sacPivots[si];
            const s = pose.sacPulse[si] ?? 1;
            sp.scale.set(s, s * 0.96 + 0.04, s);
          }
        }

        dnRig.domeGroup.visible = pose.domeScaleY > 0.005;
        if (dnRig.domeGroup.visible) {
          dnRig.domeGroup.scale.set(
            pose.domeScaleXZ * pose.domeBreathXZ,
            pose.domeScaleY * pose.domeBreathY,
            pose.domeScaleXZ * pose.domeBreathXZ
          );
          dnRig.domeGroup.position.y = 20.6 + pose.domeOffsetY + pose.domeHeaveY;
        }

        dnRig.chimneySteamMesh.visible =
          pose.chimneySteamOpacity > 0.02 && dnRig.domeGroup.visible;
        if (dnRig.chimneySteamMesh.visible) {
          dnRig.chimneySteamMesh.position.y = 24.5 + pose.chimneySteamRiseY;
          const ss = pose.chimneySteamScale;
          dnRig.chimneySteamMesh.scale.set(4.2 * ss, 3.4 * ss, 4.2 * ss);
          dnRig.chimneySteamMat.opacity = pose.chimneySteamOpacity;
        }

        dnRig.portalGroup.visible = pose.portalScale > 0.005;
        if (dnRig.portalGroup.visible) {
          dnRig.portalGroup.scale.setScalar(pose.portalScale);
          dnRig.browPivot.rotation.z = pose.browPitchZ;
          dnRig.leftMandiblePivot.rotation.y = -pose.mandibleSpread;
          dnRig.rightMandiblePivot.rotation.y = pose.mandibleSpread;
        }

        dnRig.amberSacMat.emissiveIntensity = pose.amberGlowIntensity;

        dnRig.hatchFlashMesh.visible = pose.hatchFlashOpacity > 0.01;
        if (dnRig.hatchFlashMesh.visible) {
          const hs = pose.hatchFlashScale;
          dnRig.hatchFlashMesh.scale.set(7.2 * hs, 7.2 * hs, 7.2 * hs);
          dnRig.hatchFlashMat.opacity = pose.hatchFlashOpacity * 0.62;
        }

        const showSlowAura = pose.slowAuraOpacity > 0.01;
        dnRig.slowAuraRing.visible = showSlowAura;
        if (showSlowAura) {
          const sa = 130 * pose.slowAuraScale;
          dnRig.slowAuraRing.scale.set(sa, 1, sa);
          dnRig.slowAuraRing.rotation.y = t * 0.45;
          dnRig.slowAuraMat.opacity = Math.min(0.45, pose.slowAuraOpacity * 1.45);
        }

        const showUpgrade = pose.upgradeRingOpacity > 0.01;
        dnRig.upgradeGroup.visible = showUpgrade;
        if (showUpgrade) {
          dnRig.upgradeRingA.position.y = pose.upgradeRingY;
          dnRig.upgradeRingA.rotation.y = t * 1.25;
          dnRig.upgradeRingB.position.y = 22.0 + Math.sin(t * 2.8) * 3.0;
          dnRig.upgradeRingMat.opacity = pose.upgradeRingOpacity * 0.65;
        }

        dnRig.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (dnRig.constructRing.visible) {
          dnRig.constructRing.position.y = pose.constructRingY;
          const cs = 29.5 * pose.constructRingScale;
          dnRig.constructRing.scale.set(cs, 1, cs);
          dnRig.constructRingMat.opacity = pose.constructRingOpacity * 0.55;
        }

        dnRig.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (dnRig.groundRing.visible) {
          dnRig.groundRingMat.opacity = pose.groundRingOpacity * 0.5;
        }
      } else if (!rig.defensiveTurret && rig.pulseCore) {
        // Organic idle pulse on other building energy cores
        const pulse = 1 + Math.sin(t * 3.2 + b.gridX) * (b.isProducingTitan ? 0.18 : 0.08);
        rig.pulseCore.scale.setScalar(pulse);
        rig.pulseCore.rotation.y = t * (b.isProducingTitan ? 2.6 : 0.7);
      }

      // Integrated Connected-Building Design Variant (Bio-Link Receptor Dock)
      const supportLinkInfo = this.supportLinkByTarget.get(b.id);
      if (rig.supportDock) {
        const dock = rig.supportDock;
        const showDock = Boolean(supportLinkInfo) && !b.isConstructing;
        dock.pivot.visible = showDock;
        if (showDock && supportLinkInfo) {
          const angleToBastion = Math.atan2(
            supportLinkInfo.bastion.worldY - b.worldY,
            supportLinkInfo.bastion.worldX - b.worldX
          );
          dock.pivot.rotation.y = simAngleToThreeYaw(angleToBastion);

          const af = supportLinkInfo.isActive ? 1 : 0;
          dock.resinMat.color.copy(SB_RESIN_DRY_COLOR).lerp(SB_RESIN_ACTIVE_COLOR, af);
          dock.resinMat.emissive.copy(SB_RESIN_DRY_EMISSIVE).lerp(SB_RESIN_ACTIVE_EMISSIVE, af);
          dock.resinMat.emissiveIntensity = af > 0 ? 0.85 + 0.18 * Math.sin(t * 3.0 + b.gridX) : 0.02;
          dock.resinMat.roughness = 0.82 - af * 0.66;
          dock.resinMat.clearcoat = 0.08 + af * 0.78;

          dock.trimRing.visible = af > 0;
          if (dock.trimRing.visible) {
            dock.trimMat.opacity = 0.24 + 0.14 * Math.sin(t * 2.8 + b.gridX);
            dock.trimRing.rotation.y = t * 0.45;
          }
        } else {
          dock.trimRing.visible = false;
        }
      }

      // Defensive Turret: 5-stage build, idle sweep, combat attack, upgrading forge rings & active-support fortification
      if (rig.defensiveTurret) {
        const dtRig = rig.defensiveTurret;
        const seedOffset = b.gridX * 1.7 + b.gridY * 2.3;
        if (rig.currentTurretYaw === undefined) {
          rig.currentTurretYaw = computeTurretIdleSweepYaw(t, seedOffset);
        }

        if (
          b.lastTurretAttackTime &&
          b.lastTurretAttackTime > 0 &&
          rig.lastSeenTurretAttackTime !== b.lastTurretAttackTime
        ) {
          rig.lastSeenTurretAttackTime = b.lastTurretAttackTime;
          rig.turretAttackStartTime = t;
        }

        if (
          b.lastSupportProtectedTime &&
          b.lastSupportProtectedTime > 0 &&
          rig.lastSeenSupportProtectedTime !== b.lastSupportProtectedTime
        ) {
          rig.lastSeenSupportProtectedTime = b.lastSupportProtectedTime;
          rig.supportProtectedStartTime = t;
        }

        const attackElapsed =
          rig.turretAttackStartTime !== undefined ? t - rig.turretAttackStartTime : -1;
        const supportAbsorbElapsed =
          rig.supportProtectedStartTime !== undefined ? t - rig.supportProtectedStartTime : -1;

        let nearestAngle: number | null = null;
        let bestDistSq = (b.turretRange || 260) ** 2;
        for (let ei = 0; ei < snap.enemies.length; ei++) {
          const e = snap.enemies[ei];
          if (e.hp <= 0) continue;
          const dx = e.x - b.worldX;
          const dy = e.y - b.worldY;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            nearestAngle = Math.atan2(dy, dx);
          }
        }

        const hasTarget = nearestAngle !== null;
        const aimAngle = nearestAngle ?? b.turretAimAngle ?? 0;
        const targetYaw = simAngleToThreeYaw(aimAngle);
        const isUpgrading = Boolean(b.researchQueue && b.researchQueue.length > 0);
        const isSupported = Boolean(supportLinkInfo);
        const isSupportActive = Boolean(supportLinkInfo?.isActive);

        const pose = evaluateTurretPose(
          {
            elapsedTime: t,
            dt: snap.dt,
            seedOffset,
            hasTarget,
            targetYaw,
            currentYaw: rig.currentTurretYaw,
            attackElapsed,
            isUpgrading,
            isConstructing: Boolean(b.isConstructing),
            constructionProgress: b.constructionProgress ?? 1,
            isSupported,
            isSupportActive,
            supportAbsorbElapsed,
          },
          this.turretPose
        );

        // Apply 5-stage progressive construction transforms (locked to 1.0 once constructed)
        dtRig.foundationGroup.scale.set(pose.foundationScaleXZ, pose.foundationScaleY, pose.foundationScaleXZ);

        dtRig.buttressGroup.visible = pose.buttressScale > 0.005;
        if (dtRig.buttressGroup.visible) {
          dtRig.buttressGroup.scale.setScalar(pose.buttressScale);
          dtRig.buttressGroup.position.y = pose.buttressOffsetY;
        }

        dtRig.towerGroup.visible = pose.towerScaleY > 0.005;
        if (dtRig.towerGroup.visible) {
          dtRig.towerGroup.scale.set(pose.towerScaleXZ, pose.towerScaleY, pose.towerScaleXZ);
          dtRig.towerGroup.position.y = pose.towerOffsetY;
        }

        dtRig.headPivot.visible = pose.headScale > 0.005;
        if (dtRig.headPivot.visible) {
          dtRig.headPivot.scale.setScalar(pose.headScale);
          dtRig.headPivot.position.y = 36.6 + pose.headOffsetY + pose.upgradeHeadTuckY;
        }

        dtRig.barrelPivot.visible = pose.barrelScale > 0.005;
        if (dtRig.barrelPivot.visible) {
          dtRig.barrelPivot.scale.setScalar(pose.barrelScale);
          dtRig.barrelPivot.position.x = 6.4 + pose.barrelConstructOffsetX + pose.barrelRecoilX;
        }

        // Bio-weaving rising construction scanner ring & glowing ground foundation sigil
        dtRig.constructRing.visible = pose.constructRingOpacity > 0.01;
        if (dtRig.constructRing.visible) {
          dtRig.constructRing.position.y = pose.constructRingY;
          const rScale = 23.5 * pose.constructRingScale;
          dtRig.constructRing.scale.set(rScale, rScale, 3.8);
          dtRig.constructRing.rotation.z = t * 2.4;
          dtRig.constructRingMat.opacity = pose.constructRingOpacity;
        }
        dtRig.groundRing.visible = pose.groundRingOpacity > 0.01;
        if (dtRig.groundRing.visible) {
          dtRig.groundRing.rotation.y = -t * 1.15;
          dtRig.groundRingMat.opacity = pose.groundRingOpacity;
        }

        // Turret Upgrading Calibration Forge Rings
        const showTurretUpgrade = pose.upgradeRingOpacity > 0.01;
        dtRig.upgradeGroup.visible = showTurretUpgrade;
        if (showTurretUpgrade) {
          dtRig.upgradeRingA.position.y = pose.upgradeRingY;
          dtRig.upgradeRingA.rotation.z = pose.upgradeRingSpin;
          dtRig.upgradeRingB.rotation.z = -pose.upgradeRingSpin * 0.8;
          dtRig.upgradeRingMat.opacity = pose.upgradeRingOpacity;
        }

        // Supported Turret Skin Veins (visible when linked; glowing when active, dull/terne when dry!)
        dtRig.supportVeinsGroup.visible = isSupported && !b.isConstructing;
        if (dtRig.supportVeinsGroup.visible) {
          const af = isSupportActive ? 1 : 0;
          dtRig.supportVeinsMat.color.copy(SB_RESIN_DRY_COLOR).lerp(SB_GRILLE_ACTIVE_COLOR, af);
          dtRig.supportVeinsMat.emissive.copy(SB_RESIN_DRY_EMISSIVE).lerp(SB_GRILLE_ACTIVE_EMISSIVE, af);
          dtRig.supportVeinsMat.emissiveIntensity = af > 0 ? pose.supportVeinGlow : 0.03;
        }

        // Supported Turret Extra Animation: orbiting golden fortification halo (active support ONLY!)
        const showSupportHalo = pose.supportAuraOpacity > 0.01;
        dtRig.supportHaloGroup.visible = showSupportHalo;
        if (showSupportHalo) {
          dtRig.supportHaloGroup.rotation.y = pose.supportRingSpin;
          dtRig.supportHaloGroup.position.y = 25.5 + Math.sin(t * 2.8 + seedOffset) * 1.8;
          dtRig.supportAuraMat.opacity = pose.supportAuraOpacity;
        }

        // Protective golden deflection shield flash when Support Bastion blocks damage on this turret
        const showShieldFlash = pose.supportShieldFlashOpacity > 0.01;
        dtRig.supportShieldMesh.visible = showShieldFlash;
        if (showShieldFlash) {
          const ss = pose.supportShieldScale;
          dtRig.supportShieldMesh.scale.set(27 * ss, 30 * ss, 27 * ss);
          dtRig.supportShieldMat.opacity = pose.supportShieldFlashOpacity * 0.72;
        }

        rig.currentTurretYaw = pose.headYaw;
        dtRig.headPivot.rotation.y = pose.headYaw;
        dtRig.headPivot.rotation.z = pose.headPitch;

        dtRig.upperJawPivot.rotation.z = pose.jawSpread;
        dtRig.lowerJawPivot.rotation.z = -pose.jawSpread;
        dtRig.leftJawPivot.rotation.y = pose.jawSpread * 0.85;
        dtRig.rightJawPivot.rotation.y = -pose.jawSpread * 0.85;

        dtRig.leftFeelerPivot.rotation.z = -pose.feelerSway;
        dtRig.rightFeelerPivot.rotation.z = -pose.feelerSway;

        dtRig.leftSacGroup.scale.setScalar(pose.sacPulseScale);
        dtRig.rightSacGroup.scale.setScalar(pose.sacPulseScale);
        dtRig.sacMat.emissiveIntensity = pose.sacGlowIntensity;
        dtRig.ventMat.emissiveIntensity = pose.ventGlowIntensity;

        dtRig.muzzleFlashGroup.visible = pose.muzzleFlashOpacity > 0.02;
        if (dtRig.muzzleFlashGroup.visible) {
          dtRig.muzzleFlashGroup.scale.setScalar(pose.muzzleFlashScale);
          dtRig.muzzleFlashGroup.rotation.x = t * 18;
          dtRig.muzzleFlashMat.opacity = pose.muzzleFlashOpacity;
        }
      } else if (rig.turretHead) {
        let nearestAngle: number | null = null;
        let bestDistSq = (b.turretRange || 260) ** 2;
        for (let ei = 0; ei < snap.enemies.length; ei++) {
          const e = snap.enemies[ei];
          if (e.hp <= 0) continue;
          const dx = e.x - b.worldX;
          const dy = e.y - b.worldY;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            nearestAngle = Math.atan2(dy, dx);
          }
        }
        if (nearestAngle !== null) {
          rig.turretHead.rotation.y = simAngleToThreeYaw(nearestAngle);
        } else {
          rig.turretHead.rotation.y = Math.sin(t * 0.75 + b.gridX) * 0.9;
        }
      }
    }

    // Remove dead or hidden building rigs
    for (const [id, rig] of this.buildingRigs) {
      if (!activeIds.has(id)) {
        this.disposeBuildingRigOverrides(rig);
        this.scene.remove(rig.root);
        this.buildingRigs.delete(id);
      }
    }

    // Sync 3D Viscous Armored Bio-Links spanning between Support Bastions & linked buildings
    this.syncSupportBioLinks(snap, viewMinX, viewMaxX, viewMinY, viewMaxY);
  }

  private syncSupportBioLinks(
    snap: WorldSyncSnapshot,
    viewMinX: number,
    viewMaxX: number,
    viewMinY: number,
    viewMaxY: number
  ) {
    const activeKeys = this.activeBioLinkKeys;
    activeKeys.clear();
    const t = snap.elapsedTime;
    const castShadow = this.shadowsEnabled;

    for (let i = 0; i < snap.buildings.length; i++) {
      const sb = snap.buildings[i];
      if (sb.type !== 'support_bastion' || sb.hp <= 0 || sb.isConstructing) continue;
      const linkedIds = sb.linkedBuildingIds;
      if (!linkedIds || linkedIds.length === 0) continue;

      const sbRig = this.buildingRigs.get(sb.id);
      const isActive = (sb.internalFood || 0) > 0.01;
      const bastionAbsorbElapsed =
        sbRig?.supportAbsorbStartTime !== undefined ? t - sbRig.supportAbsorbStartTime : -1;

      for (let li = 0; li < linkedIds.length; li++) {
        const targetId = linkedIds[li];
        const tb = this.buildingById.get(targetId);
        if (!tb || tb.isConstructing) continue;
        if (!this.activeBuildingIds.has(sb.id) || !this.activeBuildingIds.has(tb.id)) continue;

        const key = `${sb.id}__${tb.id}`;
        activeKeys.add(key);

        let linkRig = this.bioLinkRigs.get(key);
        if (!linkRig) {
          linkRig = this.models.createViscousBioLinkRig(castShadow);
          this.bioLinkRigs.set(key, linkRig);
          this.scene.add(linkRig.root);
        }

        const dx = tb.worldX - sb.worldX;
        const dy = tb.worldY - sb.worldY;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) {
          linkRig.root.visible = false;
          continue;
        }

        const midWorldX = (sb.worldX + tb.worldX) * 0.5;
        const midWorldY = (sb.worldY + tb.worldY) * 0.5;
        const inView =
          midWorldX >= viewMinX - 100 &&
          midWorldX <= viewMaxX + 100 &&
          midWorldY >= viewMinY - 100 &&
          midWorldY <= viewMaxY + 100;
        linkRig.root.visible = inView;
        if (!inView) continue;

        const targetRig = this.buildingRigs.get(tb.id);
        const dockR = targetRig?.supportDock?.dockRadius ?? 21.0;
        const startDist = 18.5; // plugs cleanly inside Support Bastion armored nozzle collar
        const endDist = Math.max(startDist + 10, dist - (dockR - 0.5)); // plugs inside target dock collar
        const midDist = (startDist + endDist) * 0.5;
        const spanLen = Math.max(10, endDist - startDist);
        const dirX = dx / dist;
        const dirY = dy / dist;

        linkRig.root.position.set(sb.worldX + dirX * midDist, 0, sb.worldY + dirY * midDist);
        linkRig.root.rotation.y = simAngleToThreeYaw(Math.atan2(dy, dx));
        linkRig.spanGroup.scale.set(spanLen / 24.0, 1, 1);

        // Only trigger the high-speed surge orb on the specific link whose target just absorbed damage
        const linkAbsorbElapsed =
          sb.lastSupportAbsorbTargetId === tb.id ? bastionAbsorbElapsed : -1;

        const lp = evaluateBioLinkPose(
          {
            elapsedTime: t,
            seedOffset: sb.gridX * 1.13 + tb.gridY * 1.91 + li * 0.7,
            isActive,
            absorbElapsed: linkAbsorbElapsed,
          },
          this.bioLinkPose
        );

        // Active glowing viscous amber vs dull/terne muted matte slate-brown when dry!
        const af = lp.activeFactor;
        linkRig.resinMat.color.copy(SB_RESIN_DRY_COLOR).lerp(SB_RESIN_ACTIVE_COLOR, af);
        linkRig.resinMat.emissive.copy(SB_RESIN_DRY_EMISSIVE).lerp(SB_RESIN_ACTIVE_EMISSIVE, af);
        linkRig.resinMat.emissiveIntensity = lp.resinGlowIntensity;
        linkRig.resinMat.roughness = 0.84 - af * 0.68;
        linkRig.resinMat.clearcoat = 0.06 + af * 0.8;
        linkRig.resinCoreGroup.scale.set(1, lp.resinPulseScaleY, lp.resinPulseScaleY);

        // Traveling peristaltic golden flow rings (active support ONLY; hidden when dry/terne!)
        const showPulses = lp.pulseBeadOpacity > 0.02;
        linkRig.pulseMat.opacity = lp.pulseBeadOpacity;
        for (let pi = 0; pi < 3; pi++) {
          const bead = linkRig.pulseBeads[pi];
          bead.visible = showPulses;
          if (showPulses) {
            const u = (lp.flowPhase + pi / 3) % 1;
            bead.position.x = -11.2 + u * 22.4;
            const edgeFade = Math.sin(u * Math.PI);
            const s = 5.4 + edgeFade * 1.25;
            bead.scale.set(s, s, 4.2);
          }
        }

        // High-speed bright golden damage-absorption surge traveling Bastion -> Protected Building
        const showSurge = lp.surgeOpacity > 0.02;
        linkRig.surgeOrb.visible = showSurge;
        if (showSurge) {
          linkRig.surgeOrb.position.x = -11.5 + lp.surgeProgress * 23.0;
          const surgeS = 4.6 + lp.surgeOpacity * 2.2;
          linkRig.surgeOrb.scale.set(surgeS * 1.2, surgeS, surgeS);
          linkRig.surgeMat.opacity = lp.surgeOpacity;
        }
      }
    }

    // Remove & dispose stale Bio-Link rigs
    for (const [key, linkRig] of this.bioLinkRigs) {
      if (!activeKeys.has(key)) {
        this.disposeBioLinkRig(linkRig);
        this.scene.remove(linkRig.root);
        this.bioLinkRigs.delete(key);
      }
    }
  }

  private disposeBioLinkRig(linkRig: ViscousBioLinkRig) {
    linkRig.resinMat.dispose();
    linkRig.pulseMat.dispose();
    linkRig.surgeMat.dispose();
  }

  private disposeAntRigOverrides(rig: AnimatedAntRig) {
    if (rig.soldierRig) {
      rig.soldierRig.slashMat.dispose();
    }
    if (rig.titanRig) {
      rig.titanRig.ventMat.dispose();
      rig.titanRig.shockwaveMat.dispose();
    }
    if (rig.spitterRig) {
      rig.spitterRig.acidGlowMat.dispose();
      rig.spitterRig.muzzleFlashMat.dispose();
      rig.spitterRig.cocoonMat.dispose();
      rig.spitterRig.cocoonRingMat.dispose();
      rig.spitterRig.hatchFlashMat.dispose();
    }
    if (rig.explosiveLarvaRig) {
      rig.explosiveLarvaRig.sacMat.dispose();
      rig.explosiveLarvaRig.burstMat.dispose();
      rig.explosiveLarvaRig.burstRingMat.dispose();
    }
  }

  private disposeBuildingRigOverrides(rig: AnimatedBuildingRig) {
    if (rig.harvestNest) {
      rig.harvestNest.armorMat.dispose();
      rig.harvestNest.clayMat.dispose();
      rig.harvestNest.windowMat.dispose();
      rig.harvestNest.podMat.dispose();
      rig.harvestNest.hearthMat.dispose();
      rig.harvestNest.constructRingMat.dispose();
      rig.harvestNest.groundRingMat.dispose();
      rig.harvestNest.siphonConduitMat.dispose();
      rig.harvestNest.siphonSurgeMat.dispose();
      rig.harvestNest.siphonHaloMat.dispose();
      rig.harvestNest.stealthVeilMat.dispose();
      rig.harvestNest.stealthShimmerMat.dispose();
      rig.harvestNest.mutationRingMat.dispose();
    }
    if (rig.defensiveTurret) {
      rig.defensiveTurret.sacMat.dispose();
      rig.defensiveTurret.ventMat.dispose();
      rig.defensiveTurret.muzzleFlashMat.dispose();
      rig.defensiveTurret.constructRingMat.dispose();
      rig.defensiveTurret.groundRingMat.dispose();
      rig.defensiveTurret.upgradeRingMat.dispose();
      rig.defensiveTurret.supportAuraMat.dispose();
      rig.defensiveTurret.supportVeinsMat.dispose();
      rig.defensiveTurret.supportShieldMat.dispose();
    }
    if (rig.supportBastion) {
      rig.supportBastion.crystalMat.dispose();
      rig.supportBastion.grilleMat.dispose();
      rig.supportBastion.resinMat.dispose();
      rig.supportBastion.absorbMat.dispose();
      rig.supportBastion.upgradeRingMat.dispose();
      rig.supportBastion.constructRingMat.dispose();
      rig.supportBastion.groundRingMat.dispose();
    }
    if (rig.storageDepot) {
      rig.storageDepot.nectarMat.dispose();
      rig.storageDepot.upgradeRingMat.dispose();
      rig.storageDepot.constructRingMat.dispose();
      rig.storageDepot.groundRingMat.dispose();
    }
    if (rig.soldierChamber) {
      rig.soldierChamber.eyeMat.dispose();
      rig.soldierChamber.eggMat.dispose();
      rig.soldierChamber.eggRingMat.dispose();
      rig.soldierChamber.hatchFlashMat.dispose();
      rig.soldierChamber.upgradeRingMat.dispose();
      rig.soldierChamber.constructRingMat.dispose();
      rig.soldierChamber.groundRingMat.dispose();
    }
    if (rig.spitterDen) {
      rig.spitterDen.steamMats[0].dispose();
      rig.spitterDen.steamMats[1].dispose();
      rig.spitterDen.acidMat.dispose();
      rig.spitterDen.eyeMat.dispose();
      rig.spitterDen.eggMat.dispose();
      rig.spitterDen.eggRingMat.dispose();
      rig.spitterDen.hatchFlashMat.dispose();
      rig.spitterDen.upgradeRingMat.dispose();
      rig.spitterDen.constructRingMat.dispose();
      rig.spitterDen.groundRingMat.dispose();
    }
    if (rig.mucusDiffuser) {
      for (const puff of rig.mucusDiffuser.nozzlePuffs) {
        puff.mat.dispose();
      }
      rig.mucusDiffuser.crownSteamMat.dispose();
      rig.mucusDiffuser.mucusMat.dispose();
      rig.mucusDiffuser.auraRingMat.dispose();
      rig.mucusDiffuser.constructRingMat.dispose();
      rig.mucusDiffuser.groundRingMat.dispose();
    }
    if (rig.titanChamber) {
      rig.titanChamber.furnaceMat.dispose();
      rig.titanChamber.eyeMat.dispose();
      rig.titanChamber.emberMats[0].dispose();
      rig.titanChamber.emberMats[1].dispose();
      rig.titanChamber.incubationRingMat.dispose();
      rig.titanChamber.hatchFlashMat.dispose();
      rig.titanChamber.upgradeRingMat.dispose();
      rig.titanChamber.constructRingMat.dispose();
      rig.titanChamber.groundRingMat.dispose();
    }
    if (rig.defenseNest) {
      rig.defenseNest.amberSacMat.dispose();
      rig.defenseNest.chimneySteamMat.dispose();
      rig.defenseNest.hatchFlashMat.dispose();
      rig.defenseNest.slowAuraMat.dispose();
      rig.defenseNest.upgradeRingMat.dispose();
      rig.defenseNest.constructRingMat.dispose();
      rig.defenseNest.groundRingMat.dispose();
    }
    if (rig.supportDock) {
      rig.supportDock.resinMat.dispose();
      rig.supportDock.trimMat.dispose();
    }
  }

  private syncResources(snap: WorldSyncSnapshot) {
    const activeIds = this.activeResourceIds;
    activeIds.clear();
    const castShadow = this.shadowsEnabled;
    const t = snap.elapsedTime;

    for (let i = 0; i < snap.resources.length; i++) {
      const res = snap.resources[i];
      if (res.amount <= 0) continue;
      if (
        snap.isFogOfWarEnabled &&
        snap.fogManager.getFogStateAt(res.x, res.y) === FogState.UNEXPLORED
      ) {
        continue;
      }
      activeIds.add(res.id);
      const style = res.visualStyle || 'amber_mushrooms';
      let rig = this.resourceRigs.get(res.id);
      let needsScaleUpdate = false;
      if (!rig || rig.style !== style) {
        if (rig) this.scene.remove(rig.root);
        const seedHash = Math.abs(Math.floor(res.x * 13 + res.y * 31));
        rig = this.models.createResourceRig(style, castShadow, seedHash);
        rig.root.position.set(res.x, 0, res.y);
        this.resourceRigs.set(res.id, rig);
        this.scene.add(rig.root);
        needsScaleUpdate = true;
      }

      if (needsScaleUpdate || this.resourceAmountCache.get(res.id) !== res.amount) {
        this.resourceAmountCache.set(res.id, res.amount);
        const ratio = THREE.MathUtils.clamp(res.amount / Math.max(1, res.maxAmount), 0.34, 1.0);
        rig.crystalGroup.scale.set(0.68 + ratio * 0.32, 0.52 + ratio * 0.48, 0.68 + ratio * 0.32);
      }

      // Gentle living botanical breeze / organic fungal breathing sway
      const phase = res.x * 0.025 + res.y * 0.031;
      rig.swayPivot.rotation.z = Math.sin(t * 1.45 + phase) * 0.035;
      rig.swayPivot.rotation.x = Math.cos(t * 1.15 + phase * 1.3) * 0.025;
    }

    for (const [id, rig] of this.resourceRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.resourceRigs.delete(id);
        this.resourceAmountCache.delete(id);
      }
    }
  }

  private syncProjectilesParticlesBeacons(snap: WorldSyncSnapshot) {
    // 1. Projectiles:
    //    - turret 'spine' bolts -> spinning 3D Bio-Amber Barbed Venom Bolts
    //    - spitter 'acid' & heavy mortar 'acid_heavy' -> bespoke 3D Bio-Acid Spit Glob & Heavy Acid Mortar Shell!
    const activeBolts = this.activeTurretBoltIds;
    activeBolts.clear();
    const activeAcid = this.activeAcidProjIds;
    activeAcid.clear();
    let pCount = 0;
    for (let i = 0; i < snap.projectiles.length; i++) {
      const p = snap.projectiles[i];
      if (snap.isFogOfWarEnabled && !snap.fogManager.isPositionInActiveVision(p.x, p.y)) {
        continue;
      }
      if (p.type === 'spine') {
        activeBolts.add(p.id);
        let bolt = this.turretBoltRigs.get(p.id);
        if (!bolt) {
          bolt = this.models.createTurretBoltRig();
          this.turretBoltRigs.set(p.id, bolt);
          this.scene.add(bolt.root);
        }
        const progress = THREE.MathUtils.clamp(1 - p.life / Math.max(0.05, p.maxLife), 0, 1);
        const dropFrac = Math.min(1, progress * 1.45);
        const heightY = 39.0 - dropFrac * 22.5;
        const yaw = simAngleToThreeYaw(Math.atan2(p.vy, p.vx));
        bolt.root.position.set(p.x, heightY, p.y);
        bolt.root.rotation.set(0, yaw, -0.14 * (1 - dropFrac));
        bolt.spinGroup.rotation.x = snap.elapsedTime * 15;
        const wakePulse = 0.92 + 0.16 * Math.sin(snap.elapsedTime * 34);
        bolt.wakeMesh.scale.set(wakePulse, 1, 1);
        continue;
      }

      if (p.type === 'acid' || p.type === 'acid_heavy') {
        const isHeavy = p.type === 'acid_heavy';
        activeAcid.add(p.id);
        let acidRig = this.acidProjRigs.get(p.id);
        if (!acidRig || acidRig.isHeavy !== isHeavy) {
          if (acidRig) this.scene.remove(acidRig.root);
          acidRig = this.models.createAcidProjectileRig(isHeavy);
          this.acidProjRigs.set(p.id, acidRig);
          this.scene.add(acidRig.root);
        }
        const progress = THREE.MathUtils.clamp(1 - p.life / Math.max(0.05, p.maxLife), 0, 1);
        const arcHeight = isHeavy
          ? 24.0 + Math.sin(progress * Math.PI) * 34.0 - progress * 12.0
          : 13.0 + Math.sin(progress * Math.PI) * 8.0 - progress * 2.5;
        const pitch = isHeavy
          ? (0.5 - progress) * 0.72
          : (0.5 - progress) * 0.28;
        const yaw = simAngleToThreeYaw(Math.atan2(p.vy, p.vx));
        acidRig.root.position.set(p.x, Math.max(6, arcHeight), p.y);
        acidRig.root.rotation.set(0, yaw, pitch);
        acidRig.spinGroup.rotation.x = snap.elapsedTime * (isHeavy ? 8.5 : 13.5);
        const wakePulse = 0.9 + 0.18 * Math.sin(snap.elapsedTime * 28);
        acidRig.wakeMesh.scale.set(wakePulse, 1, 1);
        continue;
      }

      if (pCount >= MAX_PROJECTILES) continue;
      const scale = p.type === 'fire_meteor' ? 1.9 : p.type === 'fire' ? 1.35 : 0.95;
      _dummy.position.set(p.x, 16, p.y);
      _dummy.rotation.set(snap.elapsedTime * 5, simAngleToThreeYaw(Math.atan2(p.vy, p.vx)), 0);
      _dummy.scale.set(scale * 1.4, scale, scale);
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(pCount, _dummy.matrix);

      if (p.type === 'fire' || p.type === 'fire_meteor') _color.setHex(0xf97316);
      else if (p.type === 'web') _color.setHex(0xe2e8f0);
      else _color.setHex(0xf59e0b);

      this.projectileMesh.setColorAt(pCount, _color);
      pCount++;
    }

    for (const [id, bolt] of this.turretBoltRigs) {
      if (!activeBolts.has(id)) {
        this.scene.remove(bolt.root);
        this.turretBoltRigs.delete(id);
      }
    }

    for (const [id, acidRig] of this.acidProjRigs) {
      if (!activeAcid.has(id)) {
        this.scene.remove(acidRig.root);
        this.acidProjRigs.delete(id);
      }
    }

    this.projectileMesh.count = pCount;
    if (pCount > 0) {
      this.projectileMesh.instanceMatrix.needsUpdate = true;
      if (this.projectileMesh.instanceColor) this.projectileMesh.instanceColor.needsUpdate = true;
    }

    // 2. 3D Debris / Combat Particles
    let ptCount = 0;
    for (let i = 0; i < snap.particles.length && ptCount < MAX_PARTICLES; i++) {
      const pt = snap.particles[i];
      if (snap.isFogOfWarEnabled && !snap.fogManager.isPositionInActiveVision(pt.x, pt.y)) {
        continue;
      }
      const lifeRatio = THREE.MathUtils.clamp(pt.life / Math.max(0.01, pt.maxLife), 0, 1);
      const s = Math.max(0.25, (pt.size / 4.2) * lifeRatio);
      const liftY = 6 + (1 - lifeRatio) * 18;
      _dummy.position.set(pt.x, liftY, pt.y);
      _dummy.rotation.set(lifeRatio * 4, lifeRatio * 3, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(ptCount, _dummy.matrix);
      try {
        _color.set(pt.color || '#f59e0b');
      } catch {
        _color.setHex(0xf59e0b);
      }
      this.particleMesh.setColorAt(ptCount, _color);
      ptCount++;
    }
    this.particleMesh.count = ptCount;
    if (ptCount > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 3. Expanding 3D Ground Beacons
    let bCount = 0;
    for (let i = 0; i < snap.beacons.length && bCount < MAX_BEACONS; i++) {
      const b = snap.beacons[i];
      const expand = 0.55 + (1 - THREE.MathUtils.clamp(b.life, 0, 1)) * 1.15;
      _dummy.position.set(b.x, 1.4, b.y);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(expand);
      _dummy.updateMatrix();
      this.beaconMesh.setMatrixAt(bCount, _dummy.matrix);
      _color.setHex(b.type === 'attack' ? 0xf43f5e : b.type === 'gather' ? 0xf59e0b : 0x34d399);
      this.beaconMesh.setColorAt(bCount, _color);
      bCount++;
    }
    this.beaconMesh.count = bCount;
    if (bCount > 0) {
      this.beaconMesh.instanceMatrix.needsUpdate = true;
      if (this.beaconMesh.instanceColor) this.beaconMesh.instanceColor.needsUpdate = true;
    }
  }

  private syncPendingBuildsAndPreview(snap: WorldSyncSnapshot) {
    // Pending Queen build blueprints
    const activeIds = this.activePendingIds;
    activeIds.clear();
    for (const pb of snap.pendingBuilds) {
      activeIds.add(pb.id);
      let grp = this.pendingBuildMeshes.get(pb.id);
      if (!grp) {
        grp = new THREE.Group();
        const w = pb.tileWidth * TILE_SIZE * 0.9;
        const d = pb.tileHeight * TILE_SIZE * 0.9;
        const boxGeo = new THREE.BoxGeometry(w, 22, d);
        const boxMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        });
        const box = new THREE.Mesh(boxGeo, boxMat);
        box.position.y = 11;
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(boxGeo),
          new THREE.LineBasicMaterial({ color: 0xfbbf24 })
        );
        wire.position.y = 11;
        grp.add(box, wire);
        this.pendingBuildMeshes.set(pb.id, grp);
        this.scene.add(grp);
      }
      grp.position.set(pb.worldX, 0, pb.worldY);
      const pulse = 1 + Math.sin(snap.elapsedTime * 5) * 0.05;
      grp.scale.set(1, pulse, 1);
    }

    for (const [id, grp] of this.pendingBuildMeshes) {
      if (!activeIds.has(id)) {
        grp.traverse((child) => {
          const m = child as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
        this.scene.remove(grp);
        this.pendingBuildMeshes.delete(id);
      }
    }

    // Active hover Build Ghost
    if (snap.buildPreview) {
      const bp = snap.buildPreview;
      const w = bp.tileWidth * TILE_SIZE;
      const d = bp.tileHeight * TILE_SIZE;
      const cx = (bp.col + bp.tileWidth * 0.5) * TILE_SIZE;
      const cz = (bp.row + bp.tileHeight * 0.5) * TILE_SIZE;
      this.buildGhostGroup.visible = true;
      this.buildGhostGroup.position.set(cx, 0, cz);
      this.buildGhostBox.scale.set(w * 0.92, 1, d * 0.92);
      this.buildGhostWire.scale.set(w * 0.92, 1, d * 0.92);
      this.buildGhostMat.color.setHex(bp.canBuild ? 0x10b981 : 0xf43f5e);
      this.buildGhostMat.emissive.setHex(bp.canBuild ? 0x059669 : 0xe11d48);
      this.buildGhostWireMat.color.setHex(bp.canBuild ? 0x34d399 : 0xfb7185);
    } else {
      this.buildGhostGroup.visible = false;
    }

    // CTF Flag
    if (snap.gameMode === 'ctf' && snap.ctfState) {
      this.ctfFlagGroup.visible = true;
      this.ctfFlagGroup.position.set(snap.ctfState.flagPos.x, 0, snap.ctfState.flagPos.y);
      this.ctfBannerMesh.rotation.y = Math.sin(snap.elapsedTime * 5) * 0.22;
    } else {
      this.ctfFlagGroup.visible = false;
    }
  }

  /**
   * Synchronizes simulation snapshot into Three.js 3D world and renders a frame.
   */
  public syncAndRender(snap: WorldSyncSnapshot) {
    if (this.disposed) return;

    // Smooth exponential damping for camera pitch transitions (Tactical <-> Cinematic)
    const targetPitch = CAMERA_PRESET_PITCH[this.viewPreset];
    this.currentPitchDeg = THREE.MathUtils.damp(
      this.currentPitchDeg,
      targetPitch,
      6.5,
      Math.max(0.001, snap.dt)
    );

    const { targetX, targetZ } = applyRtsCameraTransform(this.camera, {
      cameraX: snap.cameraX,
      cameraY: snap.cameraY,
      cameraZoom: snap.cameraZoom,
      viewWidth: snap.viewWidth,
      viewHeight: snap.viewHeight,
      pitchDeg: this.currentPitchDeg,
      shakeX: snap.shakeX,
      shakeY: snap.shakeY,
    });

    // Keep tight directional shadow frustum snapped to 32px texel grid (eliminates shadow edge shimmer while panning!)
    const snapX = Math.round(targetX / 32) * 32;
    const snapZ = Math.round(targetZ / 32) * 32;
    this.keyLight.position.set(snapX + 380, 740, snapZ + 320);
    this.keyLight.target.position.set(snapX, 0, snapZ);
    this.keyLight.target.updateMatrixWorld();

    // Generous world-space viewport bounds for culling off-screen entity animation & shadow draw calls
    const halfViewW = (snap.viewWidth / Math.max(0.35, snap.cameraZoom)) * 0.68 + 260;
    const halfViewH = (snap.viewHeight / Math.max(0.35, snap.cameraZoom)) * 0.8 + 320;
    const viewMinX = targetX - halfViewW;
    const viewMaxX = targetX + halfViewW;
    const viewMinY = targetZ - halfViewH;
    const viewMaxY = targetZ + halfViewH;

    this.syncTerrainInstancedMeshes(snap.mapTiles);
    this.syncFogOfWar(snap);
    this.syncResources(snap);
    this.syncBuildings(snap, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.syncAnts(snap, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.syncEnemies(snap, viewMinX, viewMaxX, viewMinY, viewMaxY);
    this.syncProjectilesParticlesBeacons(snap);
    this.syncPendingBuildsAndPreview(snap);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.disposed = true;
    this.cancelPendingSync();

    this.antRigs.forEach((rig) => {
      this.disposeAntRigOverrides(rig);
      this.scene.remove(rig.root);
    });
    this.antRigs.clear();
    this.enemyRigs.forEach((rig) => this.scene.remove(rig.root));
    this.enemyRigs.clear();
    this.buildingRigs.forEach((rig) => {
      this.disposeBuildingRigOverrides(rig);
      this.scene.remove(rig.root);
    });
    this.buildingRigs.clear();
    this.resourceRigs.forEach((rig) => this.scene.remove(rig.root));
    this.resourceRigs.clear();
    this.turretBoltRigs.forEach((bolt) => this.scene.remove(bolt.root));
    this.turretBoltRigs.clear();
    this.acidProjRigs.forEach((acidRig) => this.scene.remove(acidRig.root));
    this.acidProjRigs.clear();
    this.bioLinkRigs.forEach((linkRig) => {
      this.disposeBioLinkRig(linkRig);
      this.scene.remove(linkRig.root);
    });
    this.bioLinkRigs.clear();

    this.pendingBuildMeshes.forEach((grp) => {
      grp.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
      this.scene.remove(grp);
    });
    this.pendingBuildMeshes.clear();

    for (let v = 0; v < 3; v++) {
      const rm = this.rockWallMeshes[v];
      if (rm) rm.dispose();
    }
    if (this.rockSchistVeinsMesh) this.rockSchistVeinsMesh.dispose();
    if (this.mucusMesh) this.mucusMesh.dispose();
    if (this.outerCliffMesh) this.outerCliffMesh.dispose();
    this.projectileMesh.dispose();
    this.particleMesh.dispose();
    this.beaconMesh.dispose();

    this.localGeometries.forEach((g) => g.dispose());
    this.localMaterials.forEach((m) => m.dispose());
    this.fogTexture?.dispose();
    this.envTexture.dispose();
    this.textures.dispose();
    this.models.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
