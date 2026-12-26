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
  AnimatedAntRig,
  AnimatedBuildingRig,
  AnimatedEnemyRig,
  ColonyModelLibrary,
  ResourceClusterRig,
} from './models';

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

  // Static / Instanced terrain
  private floorMesh: THREE.Mesh | null = null;
  private dirtWallMesh: THREE.InstancedMesh | null = null;
  private rockWallMesh: THREE.InstancedMesh | null = null;
  private mucusMesh: THREE.InstancedMesh | null = null;
  private outerCliffMesh: THREE.InstancedMesh | null = null;
  private lastTerrainSignature = '';
  private lastMucusSignature = '';

  // 3D Fog of War overlay plane
  private fogPlane: THREE.Mesh | null = null;
  private fogCanvas: HTMLCanvasElement | null = null;
  private fogCtx: CanvasRenderingContext2D | null = null;
  private fogTexture: THREE.CanvasTexture | null = null;
  private fogUpdateAccumulator = 1.0;

  // Dynamic pooled entity maps
  private readonly antRigs = new Map<string, AnimatedAntRig>();
  private readonly enemyRigs = new Map<string, AnimatedEnemyRig>();
  private readonly buildingRigs = new Map<string, AnimatedBuildingRig>();
  private readonly resourceRigs = new Map<string, ResourceClusterRig>();
  private readonly pendingBuildMeshes = new Map<string, THREE.Group>();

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
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    this.models = new ColonyModelLibrary(this.textures.contactShadow);

    // Build subterranean cavern floor & natural perimeter cliffs
    this.initCavernFloorAndCliffs(worldWidth, worldHeight);
    this.initFogOfWarPlane(worldWidth, worldHeight, mapCols, mapRows);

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
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.floorAlbedo,
        bumpMap: this.textures.floorBump,
        bumpScale: 4.5,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.position.set(worldWidth * 0.5, 0, worldHeight * 0.5);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Outer natural basalt canyon perimeter ring framing the map smoothly below fog altitude
    const cliffGeo = this.trackGeo(new THREE.DodecahedronGeometry(62, 0));
    const cliffMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1a1c24,
        map: this.textures.rockWallAlbedo,
        bumpMap: this.textures.rockWallBump,
        bumpScale: 5,
        roughness: 0.9,
        metalness: 0.08,
      })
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

  private initFogOfWarPlane(worldWidth: number, worldHeight: number, mapCols: number, mapRows: number) {
    const texW = mapCols * 4;
    const texH = mapRows * 4;
    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = texW;
    this.fogCanvas.height = texH;
    this.fogCtx = this.fogCanvas.getContext('2d')!;
    this.fogCtx.clearRect(0, 0, texW, texH);

    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas);
    this.fogTexture.minFilter = THREE.LinearFilter;
    this.fogTexture.magFilter = THREE.LinearFilter;
    this.fogTexture.wrapS = THREE.ClampToEdgeWrapping;
    this.fogTexture.wrapT = THREE.ClampToEdgeWrapping;

    const fogGeo = this.trackGeo(new THREE.PlaneGeometry(worldWidth + 240, worldHeight + 240, 1, 1));
    fogGeo.rotateX(-Math.PI / 2);
    const fogMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.fogTexture,
        transparent: true,
        opacity: 1.0,
        depthWrite: false,
      })
    );
    this.fogPlane = new THREE.Mesh(fogGeo, fogMat);
    this.fogPlane.position.set(worldWidth * 0.5, 44, worldHeight * 0.5);
    this.fogPlane.renderOrder = 25;
    this.scene.add(this.fogPlane);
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
    // Clear existing cached rigs so next frame spawns the custom GLB immediately
    this.antRigs.forEach((rig) => this.scene.remove(rig.root));
    this.antRigs.clear();
    this.enemyRigs.forEach((rig) => this.scene.remove(rig.root));
    this.enemyRigs.clear();
    this.buildingRigs.forEach((rig) => this.scene.remove(rig.root));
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
    this.renderer.shadowMap.enabled = enableShadows;
    this.keyLight.castShadow = enableShadows;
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

  private rebuildWallMeshes(tiles: MapTile[], dirtCount: number, rockCount: number) {
    if (this.dirtWallMesh) {
      this.scene.remove(this.dirtWallMesh);
      this.dirtWallMesh.dispose();
      this.dirtWallMesh = null;
    }
    if (this.rockWallMesh) {
      this.scene.remove(this.rockWallMesh);
      this.rockWallMesh.dispose();
      this.rockWallMesh = null;
    }

    // Tapered beveled cavern wall block geometry (sculpted heights that never occlude ants behind southern walls)
    const dirtGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.62, TILE_SIZE * 0.72, 30, 4));
    dirtGeo.rotateY(Math.PI * 0.25);
    const dirtMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.dirtWallAlbedo,
        bumpMap: this.textures.dirtWallBump,
        bumpScale: 4.5,
        roughness: 0.86,
        metalness: 0.04,
      })
    );

    const rockGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.58, TILE_SIZE * 0.72, 40, 6));
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.rockWallAlbedo,
        bumpMap: this.textures.rockWallBump,
        bumpScale: 6.5,
        roughness: 0.74,
        metalness: 0.16,
      })
    );

    const dirtInst = new THREE.InstancedMesh(dirtGeo, dirtMat, Math.max(1, dirtCount));
    dirtInst.castShadow = !this.isSoftwareGl;
    dirtInst.receiveShadow = true;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockCount));
    rockInst.castShadow = !this.isSoftwareGl;
    rockInst.receiveShadow = true;

    let dIdx = 0;
    let rIdx = 0;

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (!t.blocked) continue;
      const cx = t.x + TILE_SIZE * 0.5;
      const cz = t.y + TILE_SIZE * 0.5;
      const seed = Math.sin(t.col * 12.9898 + t.row * 78.233) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const hpRatio = THREE.MathUtils.clamp(t.hp / Math.max(1, t.maxHp), 0.25, 1.0);

      if (t.type === 'wall_rock') {
        const hScale = (0.86 + frac * 0.2) * (0.45 + hpRatio * 0.55);
        _dummy.position.set(cx, 20 * hScale, cz);
        _dummy.rotation.set(0, ((t.col * 7 + t.row * 11) % 6) * (Math.PI / 6), 0);
        _dummy.scale.set(1.05, hScale, 1.05);
        _dummy.updateMatrix();
        rockInst.setMatrixAt(rIdx, _dummy.matrix);
        const tint = 0.84 + frac * 0.22;
        _color.setRGB(tint * 0.94, tint * 0.98, tint * 1.06);
        rockInst.setColorAt(rIdx, _color);
        rIdx++;
      } else {
        const hScale = (0.84 + frac * 0.2) * (0.35 + hpRatio * 0.65);
        _dummy.position.set(cx, 15 * hScale, cz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1.04, hScale, 1.04);
        _dummy.updateMatrix();
        dirtInst.setMatrixAt(dIdx, _dummy.matrix);
        const tint = 0.86 + frac * 0.22;
        _color.setRGB(tint * 1.06, tint * 0.95, tint * 0.85);
        dirtInst.setColorAt(dIdx, _color);
        dIdx++;
      }
    }

    dirtInst.count = dIdx;
    dirtInst.instanceMatrix.needsUpdate = true;
    if (dirtInst.instanceColor) dirtInst.instanceColor.needsUpdate = true;
    dirtInst.computeBoundingSphere();

    rockInst.count = rIdx;
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();

    this.dirtWallMesh = dirtInst;
    this.rockWallMesh = rockInst;
    this.scene.add(dirtInst, rockInst);
  }

  private rebuildMucusMesh(tiles: MapTile[], mucusCount: number) {
    if (this.mucusMesh) {
      this.scene.remove(this.mucusMesh);
      this.mucusMesh.dispose();
      this.mucusMesh = null;
    }
    if (mucusCount === 0) return;

    const mucusGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.64, TILE_SIZE * 0.68, 2.2, 10));
    const mucusMat = this.trackMat(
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
    );

    const inst = new THREE.InstancedMesh(mucusGeo, mucusMat, mucusCount);
    inst.receiveShadow = true;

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
    inst.computeBoundingSphere();

    this.mucusMesh = inst;
    this.scene.add(inst);
  }

  private syncFogOfWar(snap: WorldSyncSnapshot) {
    if (!this.fogPlane || !this.fogCtx || !this.fogTexture || !this.fogCanvas) return;
    this.fogPlane.visible = snap.isFogOfWarEnabled;
    if (!snap.isFogOfWarEnabled) return;

    this.fogUpdateAccumulator += snap.dt;
    if (this.fogUpdateAccumulator < 0.08 && this.fogUpdateAccumulator > 0) return;
    this.fogUpdateAccumulator = 0;

    const ctx = this.fogCtx;
    const cols = snap.mapCols;
    const rows = snap.mapRows;
    const w = this.fogCanvas.width;
    const h = this.fogCanvas.height;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(6, 5, 8, 0.94)';
    ctx.fillRect(0, 0, w, h);

    // Smoothly carve EXPLORED and VISIBLE vision circles so fog transitions feel organic, not boxy
    ctx.globalCompositeOperation = 'destination-out';
    for (let r = 0; r < rows; r++) {
      const wy = r * TILE_SIZE + TILE_SIZE * 0.5;
      const py = (r + 0.5) * 4;
      for (let c = 0; c < cols; c++) {
        const wx = c * TILE_SIZE + TILE_SIZE * 0.5;
        const state = snap.fogManager.getFogStateAt(wx, wy);
        if (state === FogState.UNEXPLORED) continue;
        const px = (c + 0.5) * 4;
        const rad = state === FogState.VISIBLE ? 5.6 : 4.6;
        const grad = ctx.createRadialGradient(px, py, 1.4, px, py, rad);
        if (state === FogState.VISIBLE) {
          grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
          grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.95)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        } else {
          grad.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    this.fogTexture.needsUpdate = true;
  }

  private syncAnts(snap: WorldSyncSnapshot) {
    const activeIds = new Set<string>();
    const t = snap.elapsedTime;
    const castShadow = !this.isSoftwareGl;

    for (const ant of snap.ants) {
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
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createAntRig(ant.caste, antQueenType, antTeam, desiredCloak, castShadow);
        this.antRigs.set(ant.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(ant.x, 0, ant.y);
      rig.bodyPivot.rotation.y = simAngleToThreeYaw(ant.angle);

      // Articulated stride & body bob animation driven by ant.legPhase
      const speedSq = ant.vx * ant.vx + ant.vy * ant.vy;
      const isMoving = speedSq > 12;
      const stride = isMoving ? Math.sin(ant.legPhase * 1.45) : Math.sin(t * 2.2 + ant.x * 0.05) * 0.08;
      rig.leftLegs.rotation.y = stride * 0.24;
      rig.rightLegs.rotation.y = -stride * 0.24;
      rig.bodyPivot.position.y = isMoving ? Math.abs(stride) * 1.15 : Math.sin(t * 2.5 + ant.y * 0.04) * 0.35;

      // Mandible snap animation during attacking or digging
      if (ant.state === 'attacking' || ant.state === 'digging') {
        const snapWave = Math.sin(t * 18) * 0.16;
        rig.mandibles.scale.set(1 + snapWave, 1, 1 - snapWave * 0.8);
      } else {
        rig.mandibles.scale.set(1, 1, 1);
      }

      // Hit flash subtle pop scale
      const hitPop = ant.hitFlashTimer > 0 ? 1.1 : 1.0;
      rig.bodyPivot.scale.setScalar(hitPop);

      // Food carry crystal + selection ring
      rig.foodCarryMesh.visible = ant.carryingAmount > 0;
      rig.selectionRing.visible = ant.selected;
      if (ant.selected) {
        const ringPulse = 1 + Math.sin(t * 5.2) * 0.04;
        const baseScale = ant.caste === 'queen' ? 18 * 1.85 : ant.caste === 'titan' ? 18 * 1.65 : 18;
        rig.selectionRing.scale.setScalar(baseScale * ringPulse);
      }

      // Follow player Queen with warm dynamic subterranean PointLight
      if (ant.caste === 'queen' && isPlayerUnit) {
        this.queenLight.position.set(ant.x, 86, ant.y);
        this.queenLight.color.setHex(snap.queenType === 'fire' ? 0xff7838 : 0xffc66d);
      }
    }

    // Remove dead or hidden ant rigs
    for (const [id, rig] of this.antRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.antRigs.delete(id);
      }
    }
  }

  private syncEnemies(snap: WorldSyncSnapshot) {
    const activeIds = new Set<string>();
    const t = snap.elapsedTime;
    const castShadow = !this.isSoftwareGl;

    for (const enemy of snap.enemies) {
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

  private syncBuildings(snap: WorldSyncSnapshot) {
    const activeIds = new Set<string>();
    const t = snap.elapsedTime;
    const castShadow = !this.isSoftwareGl;

    for (const b of snap.buildings) {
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
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createBuildingRig(b.type, b.tileWidth, b.tileHeight, bTeam, snap.queenType, castShadow);
        this.buildingRigs.set(b.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(b.worldX, 0, b.worldY);
      rig.selectionRing.visible = snap.selectedBuildingId === b.id;

      // Harvester specialization visual attachments
      if (rig.stealthRing) {
        rig.stealthRing.visible = b.specialization === 'stealth_worker';
        if (rig.stealthRing.visible) rig.stealthRing.rotation.z = t * 1.2;
      }
      if (rig.siphonSpire) {
        rig.siphonSpire.visible = b.specialization === 'passive_siphon';
      }
      if (rig.slowAuraRing) {
        rig.slowAuraRing.visible = Boolean(b.hasSlowUpgrade);
      }

      // Organic idle pulse on building energy cores
      if (rig.pulseCore) {
        const pulse = 1 + Math.sin(t * 3.2 + b.gridX) * (b.isProducingTitan ? 0.18 : 0.08);
        rig.pulseCore.scale.setScalar(pulse * (b.type === 'titan_chamber' ? 1 : 1));
        rig.pulseCore.rotation.y = t * (b.isProducingTitan ? 2.6 : 0.7);
      }

      // Turret head auto-tracks closest visible enemy
      if (rig.turretHead) {
        let nearestAngle: number | null = null;
        let bestDistSq = (b.turretRange || 260) ** 2;
        for (const e of snap.enemies) {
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

    for (const [id, rig] of this.buildingRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.buildingRigs.delete(id);
      }
    }
  }

  private syncResources(snap: WorldSyncSnapshot) {
    const activeIds = new Set<string>();
    const castShadow = !this.isSoftwareGl;

    for (const res of snap.resources) {
      if (res.amount <= 0) continue;
      activeIds.add(res.id);
      const style = res.visualStyle || 'sugar';
      let rig = this.resourceRigs.get(res.id);
      if (!rig || rig.style !== style) {
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createResourceRig(style, castShadow);
        this.resourceRigs.set(res.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(res.x, 0, res.y);
      const ratio = THREE.MathUtils.clamp(res.amount / Math.max(1, res.maxAmount), 0.28, 1.0);
      rig.crystalGroup.scale.set(0.65 + ratio * 0.35, 0.45 + ratio * 0.55, 0.65 + ratio * 0.35);
    }

    for (const [id, rig] of this.resourceRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.resourceRigs.delete(id);
      }
    }
  }

  private syncProjectilesParticlesBeacons(snap: WorldSyncSnapshot) {
    // 1. Projectiles
    let pCount = 0;
    for (let i = 0; i < snap.projectiles.length && pCount < MAX_PROJECTILES; i++) {
      const p = snap.projectiles[i];
      const scale = p.type === 'fire_meteor' ? 1.9 : p.type === 'fire' ? 1.35 : 0.95;
      _dummy.position.set(p.x, 16, p.y);
      _dummy.rotation.set(snap.elapsedTime * 5, simAngleToThreeYaw(Math.atan2(p.vy, p.vx)), 0);
      _dummy.scale.set(scale * 1.4, scale, scale);
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(pCount, _dummy.matrix);

      if (p.type === 'acid') _color.setHex(0x84cc16);
      else if (p.type === 'fire' || p.type === 'fire_meteor') _color.setHex(0xf97316);
      else if (p.type === 'web') _color.setHex(0xe2e8f0);
      else _color.setHex(0x38bdf8);

      this.projectileMesh.setColorAt(pCount, _color);
      pCount++;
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
    const activeIds = new Set<string>();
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

    // Keep tight directional shadow frustum centered on active camera ground target
    this.keyLight.position.set(targetX + 380, 740, targetZ + 320);
    this.keyLight.target.position.set(targetX, 0, targetZ);
    this.keyLight.target.updateMatrixWorld();

    this.syncTerrainInstancedMeshes(snap.mapTiles);
    this.syncFogOfWar(snap);
    this.syncResources(snap);
    this.syncBuildings(snap);
    this.syncAnts(snap);
    this.syncEnemies(snap);
    this.syncProjectilesParticlesBeacons(snap);
    this.syncPendingBuildsAndPreview(snap);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.disposed = true;
    this.cancelPendingSync();

    this.antRigs.forEach((rig) => this.scene.remove(rig.root));
    this.antRigs.clear();
    this.enemyRigs.forEach((rig) => this.scene.remove(rig.root));
    this.enemyRigs.clear();
    this.buildingRigs.forEach((rig) => this.scene.remove(rig.root));
    this.buildingRigs.clear();
    this.resourceRigs.forEach((rig) => this.scene.remove(rig.root));
    this.resourceRigs.clear();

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

    if (this.dirtWallMesh) this.dirtWallMesh.dispose();
    if (this.rockWallMesh) this.rockWallMesh.dispose();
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
