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

  // Static / Instanced terrain (shared geometries & materials reused forever — zero VRAM leaks or shader recompiles)
  private floorMesh: THREE.Mesh | null = null;
  private dirtWallMesh: THREE.InstancedMesh | null = null;
  private rockWallMesh: THREE.InstancedMesh | null = null;
  private mucusMesh: THREE.InstancedMesh | null = null;
  private dirtWallCapacity = 0;
  private rockWallCapacity = 0;
  private mucusCapacity = 0;
  private readonly dirtWallGeo: THREE.CylinderGeometry;
  private readonly dirtWallMat: THREE.MeshStandardMaterial;
  private readonly rockWallGeo: THREE.CylinderGeometry;
  private readonly rockWallMat: THREE.MeshStandardMaterial;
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
  private readonly activeAntIds = new Set<string>();
  private readonly activeEnemyIds = new Set<string>();
  private readonly activeBuildingIds = new Set<string>();
  private readonly activeResourceIds = new Set<string>();
  private readonly activePendingIds = new Set<string>();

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
    this.models = new ColonyModelLibrary(this.textures.contactShadow);

    // Initialize world-space Fog of War texture & shared uniforms BEFORE creating terrain materials
    this.fogShaderUniforms = {
      uFowMap: { value: null },
      uFowWorldSize: { value: new THREE.Vector2(Math.max(1, worldWidth), Math.max(1, worldHeight)) },
      uFowEnabled: { value: 1.0 },
    };
    this.initFogOfWarTexture(worldWidth, worldHeight, mapCols, mapRows);

    // Pre-create reusable wall & mucus geometries and PBR materials ONCE (prevents leaks & shader stalls)
    this.dirtWallGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.62, TILE_SIZE * 0.72, 30, 4));
    this.dirtWallGeo.rotateY(Math.PI * 0.25);
    this.dirtWallMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.textures.dirtWallAlbedo,
          bumpMap: this.textures.dirtWallBump,
          bumpScale: 4.5,
          roughness: 0.86,
          metalness: 0.04,
        })
      )
    );

    this.rockWallGeo = this.trackGeo(new THREE.CylinderGeometry(TILE_SIZE * 0.58, TILE_SIZE * 0.72, 40, 6));
    this.rockWallMat = this.trackMat(
      this.applyWorldFogShader(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: this.textures.rockWallAlbedo,
          bumpMap: this.textures.rockWallBump,
          bumpScale: 6.5,
          roughness: 0.74,
          metalness: 0.16,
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
    this.shadowsEnabled = enableShadows;
    this.renderer.shadowMap.enabled = enableShadows;
    this.keyLight.castShadow = enableShadows;
    if (this.dirtWallMesh) this.dirtWallMesh.castShadow = enableShadows;
    if (this.rockWallMesh) this.rockWallMesh.castShadow = enableShadows;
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
    // Reuse pre-allocated InstancedMesh buffers & shared geometries/materials (zero VRAM leaks or D3D11 shader stalls!)
    if (!this.dirtWallMesh || dirtCount > this.dirtWallCapacity) {
      if (this.dirtWallMesh) {
        this.scene.remove(this.dirtWallMesh);
        this.dirtWallMesh.dispose();
      }
      this.dirtWallCapacity = Math.max(dirtCount, tiles.length, 64);
      this.dirtWallMesh = new THREE.InstancedMesh(this.dirtWallGeo, this.dirtWallMat, this.dirtWallCapacity);
      this.dirtWallMesh.castShadow = this.shadowsEnabled;
      this.dirtWallMesh.receiveShadow = true;
      this.dirtWallMesh.frustumCulled = false;
      this.scene.add(this.dirtWallMesh);
    }

    if (!this.rockWallMesh || rockCount > this.rockWallCapacity) {
      if (this.rockWallMesh) {
        this.scene.remove(this.rockWallMesh);
        this.rockWallMesh.dispose();
      }
      this.rockWallCapacity = Math.max(rockCount, tiles.length, 64);
      this.rockWallMesh = new THREE.InstancedMesh(this.rockWallGeo, this.rockWallMat, this.rockWallCapacity);
      this.rockWallMesh.castShadow = this.shadowsEnabled;
      this.rockWallMesh.receiveShadow = true;
      this.rockWallMesh.frustumCulled = false;
      this.scene.add(this.rockWallMesh);
    }

    const dirtInst = this.dirtWallMesh;
    const rockInst = this.rockWallMesh;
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

    rockInst.count = rIdx;
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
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
    const castShadow = this.shadowsEnabled;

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
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createAntRig(ant.caste, antQueenType, antTeam, desiredCloak, castShadow);
        this.antRigs.set(ant.id, rig);
        this.scene.add(rig.root);
      }

      rig.root.position.set(ant.x, 0, ant.y);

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
    }

    // Remove dead or hidden ant rigs
    for (const [id, rig] of this.antRigs) {
      if (!activeIds.has(id)) {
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
        if (rig) this.scene.remove(rig.root);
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
        rig.pulseCore.scale.setScalar(pulse);
        rig.pulseCore.rotation.y = t * (b.isProducingTitan ? 2.6 : 0.7);
      }

      // Turret head auto-tracks closest visible enemy
      if (rig.turretHead) {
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

    for (const [id, rig] of this.buildingRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        this.buildingRigs.delete(id);
      }
    }
  }

  private syncResources(snap: WorldSyncSnapshot) {
    const activeIds = this.activeResourceIds;
    activeIds.clear();
    const castShadow = this.shadowsEnabled;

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
      const style = res.visualStyle || 'sugar';
      let rig = this.resourceRigs.get(res.id);
      let needsScaleUpdate = false;
      if (!rig || rig.style !== style) {
        if (rig) this.scene.remove(rig.root);
        rig = this.models.createResourceRig(style, castShadow);
        rig.root.position.set(res.x, 0, res.y);
        this.resourceRigs.set(res.id, rig);
        this.scene.add(rig.root);
        needsScaleUpdate = true;
      }

      if (needsScaleUpdate || this.resourceAmountCache.get(res.id) !== res.amount) {
        this.resourceAmountCache.set(res.id, res.amount);
        const ratio = THREE.MathUtils.clamp(res.amount / Math.max(1, res.maxAmount), 0.28, 1.0);
        rig.crystalGroup.scale.set(0.65 + ratio * 0.35, 0.45 + ratio * 0.55, 0.65 + ratio * 0.35);
      }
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
    // 1. Projectiles
    let pCount = 0;
    for (let i = 0; i < snap.projectiles.length && pCount < MAX_PROJECTILES; i++) {
      const p = snap.projectiles[i];
      if (snap.isFogOfWarEnabled && !snap.fogManager.isPositionInActiveVision(p.x, p.y)) {
        continue;
      }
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
