/**
 * Ant Colony 3D - Procedural Composite PBR 3D Models (3-12+ Parts per Subject)
 *
 * Every hero unit, enemy species, building, and resource cluster is assembled as a
 * grounded bottom-center (Y = 0) THREE.Group with distinct silhouette scales,
 * contrasting PBR roughness/metalness, articulated animation pivots, and optional
 * runtime GLB override support via GLTFLoader (zero unhosted asset fetches).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AntCaste, BuildingType, EnemyType, QueenType } from '../types';
import { ClassicQueenTexturePack, createClassicQueenTexturePack } from './queenTextures';
import { HarvestNestTexturePack, createHarvestNestTexturePack } from './harvesterTextures';
import { ResourceWorkerTexturePack, createResourceWorkerTexturePack } from './workerTextures';
import { FoodPlantModelFactory, FoodPlantRig } from './foodPlantModels';
import { AnyFoodResourceStyle } from './environmentAssetsAnimation';

export interface QueenLegRig {
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  side: -1 | 1;
}

export interface ResourceWorkerRigParts {
  scaleGroup: THREE.Group;
  upperTorsoPivot: THREE.Group;
  headPivot: THREE.Group;
  gasterPivot: THREE.Group;
  leftAntennaPivot: THREE.Group;
  rightAntennaPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  legPivots: {
    midLeft: QueenLegRig;
    midRight: QueenLegRig;
    hindLeft: QueenLegRig;
    hindRight: QueenLegRig;
  };
  backpackPivot: THREE.Group;
  backpackFoodGroup: THREE.Group;
  scoopNuggetMesh: THREE.Mesh;
  depositPourGroup: THREE.Group;
  depositPourNuggets: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
}

export interface AnimatedAntRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLegs: THREE.Group;
  rightLegs: THREE.Group;
  mandibles: THREE.Group;
  selectionRing: THREE.Mesh;
  foodCarryMesh: THREE.Mesh;
  crownOrGlow?: THREE.Object3D;
  queenScaleGroup?: THREE.Group;
  upperTorsoPivot?: THREE.Group;
  headPivot?: THREE.Group;
  leftWingPivot?: THREE.Object3D;
  rightWingPivot?: THREE.Object3D;
  leftArmPivot?: THREE.Object3D;
  rightArmPivot?: THREE.Object3D;
  leftForearmPivot?: THREE.Object3D;
  rightForearmPivot?: THREE.Object3D;
  gasterPivot?: THREE.Object3D;
  queenLegPivots?: {
    midLeft: QueenLegRig;
    midRight: QueenLegRig;
    hindLeft: QueenLegRig;
    hindRight: QueenLegRig;
  };
  meleeSlashArcs?: {
    group: THREE.Group;
    arcA: THREE.Mesh;
    arcB: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  };
  buildWeaveVfx?: {
    group: THREE.Group;
    hexRing: THREE.Mesh;
    coreOrb: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  };
  sovereignAuraVfx?: {
    groundGroup: THREE.Group;
    outerRing: THREE.Mesh;
    innerSigil: THREE.Mesh;
    crownHalo: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
  };
  // Lightweight per-rig runtime kinematics trackers (zero allocations per frame)
  prevX?: number;
  prevY?: number;
  prevLegPhase?: number;
  walkPhaseAccum?: number;
  moveWeight?: number;
  combatWeight?: number;
  lastSeenAttackTime?: number;
  strikeStartTime?: number;
  strikeVariant?: number;
  digStartTime?: number;
  lastSeenBuildTime?: number;
  buildStartTime?: number;
  idleDuration?: number;
  nextFidgetDelay?: number;
  activeFidgetType?: -1 | 0 | 1 | 2;
  fidgetStartTime?: number;
  fidgetCounter?: number;
  moveOrderCount?: number;
  lastTargetX?: number;
  lastTargetY?: number;
  movingDuration?: number;
  moveWingBeatStartTime?: number;
  moveWingBeatCount?: number;
  nextMoveWingBeatDelay?: number;
  resourceWorker?: ResourceWorkerRigParts;
  soldierRig?: SoldierRigParts;
  titanRig?: TitanRigParts;
  spitterRig?: SpitterRigParts;
  explosiveLarvaRig?: ExplosiveLarvaRigParts;
  lastSeenHarvestTime?: number;
  harvestStartTime?: number;
  lastSeenDepositTime?: number;
  depositStartTime?: number;
  lastSeenMorphCompleteTime?: number;
  morphHatchStartTime?: number;
  caste: AntCaste;
  queenType: QueenType;
  teamColorKey: string;
  isCloaked: boolean;
}

export interface AnimatedEnemyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLegs: THREE.Group;
  rightLegs: THREE.Group;
  wingsOrAccent?: THREE.Object3D;
  type: EnemyType;
}

export interface HarvestNestRigParts {
  bodyGroup: THREE.Group;
  foundationGroup: THREE.Group;
  podsAndGateGroup: THREE.Group;
  drumAndWindowsGroup: THREE.Group;
  domeGroup: THREE.Group;
  crownGroup: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  podMeshes: [THREE.Object3D, THREE.Object3D, THREE.Object3D, THREE.Object3D];
  armorMat: THREE.MeshPhysicalMaterial;
  clayMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  podMat: THREE.MeshStandardMaterial;
  hearthMat: THREE.MeshStandardMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;

  // Variant 1: Passive Siphon ("Nid-Siphon Bio-Extracteur")
  siphonChimneyGroup: THREE.Group;
  siphonConduitsGroup: THREE.Group;
  siphonCocoonGroup: THREE.Group;
  siphonSurgeRing: THREE.Mesh;
  siphonSporeHalo: THREE.Group;
  siphonConduitMat: THREE.MeshStandardMaterial;
  siphonSurgeMat: THREE.MeshBasicMaterial;
  siphonHaloMat: THREE.MeshBasicMaterial;

  // Variant 2: Stealth Worker ("Nid d'Ombre / Terrier Furtif")
  stealthDomeGroup: THREE.Group;
  stealthCrownGroup: THREE.Group;
  stealthAntennaPivots: THREE.Group[];
  stealthGateGroup: THREE.Group;
  stealthHatchCowl: THREE.Group;
  stealthGroundVeil: THREE.Group;
  stealthShimmerMesh: THREE.Mesh;
  stealthVeilMat: THREE.MeshBasicMaterial;
  stealthShimmerMat: THREE.MeshBasicMaterial;

  // Specialization mutation burst VFX ring
  mutationRing: THREE.Mesh;
  mutationRingMat: THREE.MeshBasicMaterial;
}

export interface DefensiveTurretRigParts {
  foundationGroup: THREE.Group;
  buttressGroup: THREE.Group;
  towerGroup: THREE.Group;
  headPivot: THREE.Group;
  barrelPivot: THREE.Group;
  upperJawPivot: THREE.Group;
  lowerJawPivot: THREE.Group;
  leftJawPivot: THREE.Group;
  rightJawPivot: THREE.Group;
  leftFeelerPivot: THREE.Group;
  rightFeelerPivot: THREE.Group;
  leftSacGroup: THREE.Group;
  rightSacGroup: THREE.Group;
  muzzleFlashGroup: THREE.Group;
  sacMat: THREE.MeshPhysicalMaterial;
  ventMat: THREE.MeshStandardMaterial;
  muzzleFlashMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
  // Upgrading calibration forge VFX
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  // Active Support Bastion fortified extra animation & shield deflect VFX
  supportHaloGroup: THREE.Group;
  supportAuraMat: THREE.MeshBasicMaterial;
  supportVeinsGroup: THREE.Group;
  supportVeinsMat: THREE.MeshStandardMaterial;
  supportShieldMesh: THREE.Mesh;
  supportShieldMat: THREE.MeshBasicMaterial;
}

export interface SupportBastionRigParts {
  baseDrumGroup: THREE.Group;
  nozzlesGroup: THREE.Group;
  domeGroup: THREE.Group;
  clawsGroup: THREE.Group;
  crystalPivot: THREE.Group;
  crystalMat: THREE.MeshPhysicalMaterial;
  grilleMat: THREE.MeshStandardMaterial;
  resinMat: THREE.MeshPhysicalMaterial;
  absorbDomeMesh: THREE.Mesh;
  absorbRingMesh: THREE.Mesh;
  absorbMat: THREE.MeshBasicMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface SupportDockRigParts {
  pivot: THREE.Group;
  resinMat: THREE.MeshPhysicalMaterial;
  trimRing: THREE.Mesh;
  trimMat: THREE.MeshBasicMaterial;
  dockRadius: number;
}

export interface ViscousBioLinkRig {
  root: THREE.Group;
  spanGroup: THREE.Group;
  resinCoreGroup: THREE.Group;
  resinMat: THREE.MeshPhysicalMaterial;
  pulseBeads: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
  pulseMat: THREE.MeshBasicMaterial;
  surgeOrb: THREE.Mesh;
  surgeMat: THREE.MeshBasicMaterial;
}

export interface TurretBoltRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  wakeMesh: THREE.Mesh;
}

export interface StorageDepotRigParts {
  foundationGroup: THREE.Group;
  silosGroup: THREE.Group;
  sacsGroup: THREE.Group;
  sacPivots: [THREE.Group, THREE.Group, THREE.Group];
  crownGroup: THREE.Group;
  leftClawPivot: THREE.Group;
  rightClawPivot: THREE.Group;
  craneGroup: THREE.Group;
  craneBoomPivot: THREE.Group;
  bucketPivot: THREE.Group;
  nectarMat: THREE.MeshPhysicalMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface SoldierChamberRigParts {
  foundationGroup: THREE.Group;
  drumGroup: THREE.Group;
  domeGroup: THREE.Group;
  portalGroup: THREE.Group;
  browPivot: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  fangsGroup: THREE.Group;
  hornsGroup: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  eggCradleGroup: THREE.Group;
  eggPivot: THREE.Group;
  eggMat: THREE.MeshPhysicalMaterial;
  eggRingMesh: THREE.Mesh;
  eggRingMat: THREE.MeshBasicMaterial;
  hatchFlashMesh: THREE.Mesh;
  hatchFlashMat: THREE.MeshBasicMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface SoldierRigParts {
  scaleGroup: THREE.Group;
  upperTorsoPivot: THREE.Group;
  headPivot: THREE.Group;
  gasterPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  slashGroup: THREE.Group;
  slashMat: THREE.MeshBasicMaterial;
}

export interface TitanRigParts {
  scaleGroup: THREE.Group;
  upperTorsoPivot: THREE.Group;
  headPivot: THREE.Group;
  gasterPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  ventMat: THREE.MeshStandardMaterial;
  shockwaveMesh: THREE.Mesh;
  shockwaveMat: THREE.MeshBasicMaterial;
}

export interface SpitterRigParts {
  scaleGroup: THREE.Group;
  chassisGroup: THREE.Group;
  headPivot: THREE.Group;
  leftAntennaPivot: THREE.Group;
  rightAntennaPivot: THREE.Group;
  baseGasterGroup: THREE.Group;
  baseDroolMesh: THREE.Mesh;
  heavyGasterGroup: THREE.Group;
  heavyCannonGroup: THREE.Group;
  cannonBarrelPivot: THREE.Group;
  heavyDroolMesh: THREE.Mesh;
  heavyBladders: THREE.Object3D[];
  acidGlowMat: THREE.MeshPhysicalMaterial;
  baseMuzzleFlash: THREE.Mesh;
  heavyMuzzleFlash: THREE.Mesh;
  muzzleFlashMat: THREE.MeshBasicMaterial;
  cocoonGroup: THREE.Group;
  cocoonPivot: THREE.Group;
  cocoonMat: THREE.MeshPhysicalMaterial;
  cocoonRingMesh: THREE.Mesh;
  cocoonRingMat: THREE.MeshBasicMaterial;
  hatchFlashMesh: THREE.Mesh;
  hatchFlashMat: THREE.MeshBasicMaterial;
}

export interface SpitterDenRigParts {
  foundationGroup: THREE.Group;
  bodyGroup: THREE.Group;
  vatsGroup: THREE.Group;
  vatPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  domeGroup: THREE.Group;
  rearBackGroup: THREE.Group;
  portalGroup: THREE.Group;
  browPivot: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  steamPuffs: [THREE.Mesh, THREE.Mesh];
  steamMats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  acidMat: THREE.MeshPhysicalMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  eggCradleGroup: THREE.Group;
  eggPivot: THREE.Group;
  eggMat: THREE.MeshPhysicalMaterial;
  eggRingMesh: THREE.Mesh;
  eggRingMat: THREE.MeshBasicMaterial;
  hatchFlashMesh: THREE.Mesh;
  hatchFlashMat: THREE.MeshBasicMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface MucusDiffuserRigParts {
  foundationGroup: THREE.Group;
  vatsGroup: THREE.Group;
  vatPivots: THREE.Group[];
  domeGroup: THREE.Group;
  nozzlesGroup: THREE.Group;
  portalGroup: THREE.Group;
  droolMeshes: THREE.Mesh[];
  nozzlePuffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; angle: number; slot: 0 | 1 }[];
  crownSteamMesh: THREE.Mesh;
  crownSteamMat: THREE.MeshBasicMaterial;
  mucusMat: THREE.MeshPhysicalMaterial;
  auraRing: THREE.Mesh;
  auraRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface TitanChamberRigParts {
  foundationGroup: THREE.Group;
  bastionsGroup: THREE.Group;
  cruciblePivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  drumGroup: THREE.Group;
  domeGroup: THREE.Group;
  portalGroup: THREE.Group;
  browPivot: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  furnaceMat: THREE.MeshPhysicalMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  emberPuffs: [THREE.Mesh, THREE.Mesh];
  emberMats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  incubationGroup: THREE.Group;
  incubationOrb: THREE.Mesh;
  incubationRing: THREE.Mesh;
  incubationRingMat: THREE.MeshBasicMaterial;
  hatchFlashMesh: THREE.Mesh;
  hatchFlashMat: THREE.MeshBasicMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface ExplosiveLarvaRigParts {
  chassisGroup: THREE.Group;
  sacPivot: THREE.Group;
  headPivot: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  leftLegPivots: THREE.Group[];
  rightLegPivots: THREE.Group[];
  sacMat: THREE.MeshPhysicalMaterial;
  burstMesh: THREE.Mesh;
  burstMat: THREE.MeshBasicMaterial;
  burstRing: THREE.Mesh;
  burstRingMat: THREE.MeshBasicMaterial;
}

export interface DefenseNestRigParts {
  foundationGroup: THREE.Group;
  vatsGroup: THREE.Group;
  drumGroup: THREE.Group;
  domeGroup: THREE.Group;
  portalGroup: THREE.Group;
  browPivot: THREE.Group;
  leftMandiblePivot: THREE.Group;
  rightMandiblePivot: THREE.Group;
  sacPivots: THREE.Group[];
  amberSacMat: THREE.MeshPhysicalMaterial;
  chimneySteamMesh: THREE.Mesh;
  chimneySteamMat: THREE.MeshBasicMaterial;
  hatchFlashMesh: THREE.Mesh;
  hatchFlashMat: THREE.MeshBasicMaterial;
  slowAuraRing: THREE.Mesh;
  slowAuraMat: THREE.MeshBasicMaterial;
  upgradeGroup: THREE.Group;
  upgradeRingA: THREE.Group;
  upgradeRingB: THREE.Mesh;
  upgradeRingMat: THREE.MeshBasicMaterial;
  constructRing: THREE.Mesh;
  constructRingMat: THREE.MeshBasicMaterial;
  groundRing: THREE.Mesh;
  groundRingMat: THREE.MeshBasicMaterial;
}

export interface AcidProjectileRig {
  root: THREE.Group;
  spinGroup: THREE.Group;
  wakeMesh: THREE.Mesh;
  droplets: [THREE.Mesh, THREE.Mesh, THREE.Mesh];
  isHeavy: boolean;
}

export interface AnimatedBuildingRig {
  root: THREE.Group;
  turretHead?: THREE.Group;
  defensiveTurret?: DefensiveTurretRigParts;
  supportBastion?: SupportBastionRigParts;
  storageDepot?: StorageDepotRigParts;
  soldierChamber?: SoldierChamberRigParts;
  spitterDen?: SpitterDenRigParts;
  mucusDiffuser?: MucusDiffuserRigParts;
  titanChamber?: TitanChamberRigParts;
  defenseNest?: DefenseNestRigParts;
  supportDock?: SupportDockRigParts;
  lastSeenTurretAttackTime?: number;
  turretAttackStartTime?: number;
  currentTurretYaw?: number;
  lastSeenSupportAbsorbTime?: number;
  supportAbsorbStartTime?: number;
  lastSeenSupportProtectedTime?: number;
  supportProtectedStartTime?: number;
  lastSeenUnitHatchTime?: number;
  unitHatchStartTime?: number;
  pulseCore?: THREE.Object3D;
  stealthRing?: THREE.Object3D;
  siphonSpire?: THREE.Object3D;
  slowAuraRing?: THREE.Mesh;
  harvestNest?: HarvestNestRigParts;
  lastHarvesterVariant?: 'none' | 'passive_siphon' | 'stealth_worker';
  mutationStartTime?: number;
  selectionRing: THREE.Mesh;
  type: BuildingType;
  teamColorKey: string;
}

export type ResourceClusterRig = FoodPlantRig;

const TEAM_HEX: Record<string, { primary: number; trim: number; glow: number }> = {
  red: { primary: 0xb83227, trim: 0xf59e0b, glow: 0xfb7185 },
  blue: { primary: 0x2563eb, trim: 0x38bdf8, glow: 0x60a5fa },
  green: { primary: 0x15803d, trim: 0x4ade80, glow: 0x34d399 },
  purple: { primary: 0x7e22ce, trim: 0xd946ef, glow: 0xc084fc },
  fire: { primary: 0x991b1b, trim: 0xf97316, glow: 0xfbbf24 },
};

/**
 * Shared geometry & PBR material library. Created once per renderer and disposed cleanly.
 */
export class ColonyModelLibrary {
  public readonly geometries: THREE.BufferGeometry[] = [];
  public readonly materials: THREE.Material[] = [];
  public readonly textures: THREE.Texture[] = [];
  private readonly foodPlants: FoodPlantModelFactory;

  private readonly shadowMat: THREE.MeshBasicMaterial;
  private readonly shadowGeo: THREE.CircleGeometry;
  private readonly unitSelGeo: THREE.RingGeometry;
  private readonly bldgSelGeo: THREE.RingGeometry;

  // Shared insect body parts
  private readonly sphereGeo: THREE.SphereGeometry;
  private readonly gasterGeo: THREE.LatheGeometry;
  private readonly legGeo: THREE.CapsuleGeometry;
  private readonly mandibleGeo: THREE.ConeGeometry;
  private readonly antennaGeo: THREE.CylinderGeometry;
  private readonly spikeGeo: THREE.ConeGeometry;
  private readonly crystalGeo: THREE.OctahedronGeometry;
  private readonly domeMoundGeo: THREE.LatheGeometry;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly boxGeo: THREE.BoxGeometry;
  private readonly cylGeo: THREE.CylinderGeometry;
  private readonly queenWingGeo: THREE.ShapeGeometry;
  private readonly queenAntennaGeo: THREE.TubeGeometry;
  private readonly queenMandibleGeo: THREE.TubeGeometry;

  // Reusable shared materials (varied roughness >= 0.25 between glossy chitin and matte legs)
  private readonly matteLegMat: THREE.MeshStandardMaterial;
  private readonly obsidianChitinMat: THREE.MeshStandardMaterial;
  private readonly mandibleMat: THREE.MeshStandardMaterial;
  private readonly eyeAmberMat: THREE.MeshStandardMaterial;
  private readonly eyeCrimsonMat: THREE.MeshStandardMaterial;
  private readonly acidGlowMat: THREE.MeshStandardMaterial;
  private readonly fireEmissiveMat: THREE.MeshStandardMaterial;
  private readonly goldTrimMat: THREE.MeshStandardMaterial;
  private readonly foodNuggetMat: THREE.MeshStandardMaterial;
  private readonly selectionAllyMat: THREE.MeshBasicMaterial;
  private readonly selectionGoldMat: THREE.MeshBasicMaterial;
  private readonly hiveClayMat: THREE.MeshStandardMaterial;
  private readonly hiveDarkMat: THREE.MeshStandardMaterial;
  private readonly mucusCoreMat: THREE.MeshStandardMaterial;
  private readonly cyanStealthMat: THREE.MeshStandardMaterial;
  private readonly stoneBaseMat: THREE.MeshStandardMaterial;
  private readonly wingMat: THREE.MeshStandardMaterial;
  private readonly queenArmorMat: THREE.MeshPhysicalMaterial;
  private readonly queenArmorHighlightMat: THREE.MeshPhysicalMaterial;
  private readonly queenGasterMat: THREE.MeshPhysicalMaterial;
  private readonly queenJointMat: THREE.MeshStandardMaterial;
  private readonly queenGoldMat: THREE.MeshPhysicalMaterial;
  private readonly queenMandibleMat: THREE.MeshStandardMaterial;
  private readonly queenGemMat: THREE.MeshPhysicalMaterial;
  private readonly queenWingMat: THREE.MeshPhysicalMaterial;
  private readonly queenTexPack: ClassicQueenTexturePack | null;
  private readonly harvesterTexPack: HarvestNestTexturePack | null;
  private readonly harvesterArmorMat: THREE.MeshPhysicalMaterial;
  private readonly harvesterClayMat: THREE.MeshStandardMaterial;
  private readonly harvesterWindowBaseMat: THREE.MeshStandardMaterial;
  private readonly harvesterNectarBaseMat: THREE.MeshStandardMaterial;
  private readonly harvesterDarkCavityMat: THREE.MeshStandardMaterial;
  private readonly harvesterBronzeTrimMat: THREE.MeshStandardMaterial;
  private readonly harvesterDomeGeo: THREE.LatheGeometry;
  private readonly harvesterArchGeo: THREE.TorusGeometry;
  private readonly harvesterButtressGeo: THREE.TubeGeometry;
  private readonly harvesterClerestoryGeo: THREE.CylinderGeometry;
  private readonly harvesterSiphonTubeRearGeo: THREE.TubeGeometry;
  private readonly harvesterSiphonTubeFlankGeo: THREE.TubeGeometry;
  private readonly harvesterStealthAntennaGeo: THREE.TubeGeometry;
  private readonly harvesterShimmerBandGeo: THREE.CylinderGeometry;
  private readonly workerTexPack: ResourceWorkerTexturePack | null;
  private readonly workerLeatherMat: THREE.MeshStandardMaterial;
  private readonly workerStrapMat: THREE.MeshStandardMaterial;
  private readonly workerFoodMat: THREE.MeshPhysicalMaterial;
  private readonly workerEyeMat: THREE.MeshPhysicalMaterial;
  private readonly workerCavityMat: THREE.MeshStandardMaterial;
  private readonly turretRearPipeGeo: THREE.TubeGeometry;
  private readonly turretJawGeo: THREE.TubeGeometry;
  private readonly turretFeelerGeo: THREE.TubeGeometry;
  private readonly turretBoltCoreGeo: THREE.LatheGeometry;
  private readonly turretBoltWakeGeo: THREE.ConeGeometry;
  private readonly turretBarrelMat: THREE.MeshStandardMaterial;
  private readonly turretSacBaseMat: THREE.MeshPhysicalMaterial;
  private readonly turretVentBaseMat: THREE.MeshStandardMaterial;
  private readonly turretBoltCoreMat: THREE.MeshStandardMaterial;
  private readonly turretBoltTipMat: THREE.MeshStandardMaterial;
  private readonly turretBoltWakeMat: THREE.MeshBasicMaterial;
  private readonly supportFeederTubeGeo: THREE.TubeGeometry;
  private readonly supportClawGeo: THREE.TubeGeometry;
  private readonly supportCrystalGeo: THREE.LatheGeometry;
  private readonly supportResinBaseMat: THREE.MeshPhysicalMaterial;
  private readonly supportCrystalBaseMat: THREE.MeshPhysicalMaterial;
  private readonly supportGrilleBaseMat: THREE.MeshStandardMaterial;
  private readonly acidProjCoreMat: THREE.MeshPhysicalMaterial;
  private readonly acidProjDropletMat: THREE.MeshStandardMaterial;
  private readonly acidProjWakeMat: THREE.MeshBasicMaterial;
  private readonly acidProjHeavyCoreMat: THREE.MeshPhysicalMaterial;
  private readonly acidProjHeavyWakeMat: THREE.MeshBasicMaterial;

  private readonly dynamicMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly customGlbTemplates = new Map<string, THREE.Group>();
  private readonly gltfLoader = new GLTFLoader();

  constructor(contactShadowTexture?: THREE.Texture, maxAnisotropy = 4) {
    // Shared unit primitives & sculpted Lathe geometries
    this.sphereGeo = this.trackGeo(new THREE.SphereGeometry(1, 18, 14));
    this.gasterGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, -1.35),
          new THREE.Vector2(0.52, -1.05),
          new THREE.Vector2(0.95, -0.35),
          new THREE.Vector2(1.0, 0.25),
          new THREE.Vector2(0.76, 0.85),
          new THREE.Vector2(0.28, 1.18),
          new THREE.Vector2(0.01, 1.25),
        ],
        24
      )
    );
    this.gasterGeo.rotateZ(Math.PI * 0.5);

    this.domeMoundGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(1.08, 0.0),
          new THREE.Vector2(1.0, 0.22),
          new THREE.Vector2(0.86, 0.55),
          new THREE.Vector2(0.62, 0.85),
          new THREE.Vector2(0.32, 1.02),
          new THREE.Vector2(0.01, 1.08),
        ],
        16
      )
    );

    this.legGeo = this.trackGeo(new THREE.CapsuleGeometry(0.14, 0.85, 4, 6));
    this.mandibleGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 1.0, 6));
    this.antennaGeo = this.trackGeo(new THREE.CylinderGeometry(0.05, 0.09, 1.0, 5));
    this.spikeGeo = this.trackGeo(new THREE.ConeGeometry(0.34, 1.2, 6));
    this.crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(1, 0));
    this.ringGeo = this.trackGeo(new THREE.TorusGeometry(1, 0.14, 8, 22));
    this.boxGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    this.cylGeo = this.trackGeo(new THREE.CylinderGeometry(0.85, 1.0, 1.0, 12));

    this.shadowGeo = this.trackGeo(new THREE.CircleGeometry(1, 18));
    this.shadowGeo.rotateX(-Math.PI / 2);

    this.unitSelGeo = this.trackGeo(new THREE.RingGeometry(0.84, 1.05, 28));
    this.unitSelGeo.rotateX(-Math.PI / 2);

    this.bldgSelGeo = this.trackGeo(new THREE.RingGeometry(0.92, 1.08, 36));
    this.bldgSelGeo.rotateX(-Math.PI / 2);

    // Sculpted Classic Queen elongated insect wing blade (extends along -X from root at 0,0)
    this.queenWingGeo = this.trackGeo(this.createQueenWingGeometry());

    // Sweeping elbowed antenna curve (root at origin, arching forward-up-outward along +X/+Y/+Z)
    const antCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(2.4, 2.2, 1.5),
      new THREE.Vector3(5.6, 2.6, 3.8),
      new THREE.Vector3(8.4, 0.8, 5.4),
      new THREE.Vector3(10.2, -1.2, 6.2),
    ]);
    this.queenAntennaGeo = this.trackGeo(new THREE.TubeGeometry(antCurve, 14, 0.34, 6, false));

    // Curved inward-hooking mandible fang (right side +Z curving toward midline)
    const mandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 1.2),
      new THREE.Vector3(2.2, -0.5, 2.0),
      new THREE.Vector3(4.1, -1.2, 1.35),
      new THREE.Vector3(4.7, -1.6, 0.25),
    ]);
    this.queenMandibleGeo = this.trackGeo(new THREE.TubeGeometry(mandCurve, 10, 0.56, 6, false));

    // Sculpted Harvest Nest bell-curved carapace dome profile (unit height, radius ~1.0 at base)
    this.harvesterDomeGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(1.06, 0.0),
          new THREE.Vector2(1.02, 0.16),
          new THREE.Vector2(0.92, 0.40),
          new THREE.Vector2(0.75, 0.66),
          new THREE.Vector2(0.50, 0.88),
          new THREE.Vector2(0.28, 1.0),
          new THREE.Vector2(0.22, 1.04),
        ],
        20
      )
    );

    // Semi-circular arched tunnel hood rim for Harvest Nest radial portals
    this.harvesterArchGeo = this.trackGeo(new THREE.TorusGeometry(1.0, 0.24, 8, 14, Math.PI));

    // Sweeping arched chitin mandible/leg buttress framing the Harvest Nest hero front gateway
    const buttressCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 7.6, 0),
      new THREE.Vector3(2.8, 7.0, 2.2),
      new THREE.Vector3(4.6, 4.0, 4.4),
      new THREE.Vector3(5.2, 0.5, 5.6),
    ]);
    this.harvesterButtressGeo = this.trackGeo(new THREE.TubeGeometry(buttressCurve, 12, 0.92, 7, false));
    this.harvesterClerestoryGeo = this.trackGeo(new THREE.CylinderGeometry(15.2, 17.4, 7.6, 24, 1, true));

    // Shared organic curved bio-conduit tubes linking the 4 flank pods into the Siphon crown
    const rearSiphonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 15.0, 20.3),
      new THREE.Vector3(0, 25.4, 18.8),
      new THREE.Vector3(0, 33.8, 11.4),
      new THREE.Vector3(0, 38.0, 4.9),
    ]);
    this.harvesterSiphonTubeRearGeo = this.trackGeo(new THREE.TubeGeometry(rearSiphonCurve, 16, 1.35, 8, false));

    const flankSiphonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 13.0, 21.3),
      new THREE.Vector3(0, 23.8, 19.2),
      new THREE.Vector3(0, 33.2, 11.6),
      new THREE.Vector3(0, 37.6, 4.9),
    ]);
    this.harvesterSiphonTubeFlankGeo = this.trackGeo(new THREE.TubeGeometry(flankSiphonCurve, 16, 1.22, 8, false));

    // Slender curving sensory scout antenna for Stealth Worker Harvest Nest crown
    const stealthAntennaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 3.6, 2.2),
      new THREE.Vector3(0, 6.2, 6.2),
      new THREE.Vector3(0, 7.2, 10.2),
    ]);
    this.harvesterStealthAntennaGeo = this.trackGeo(new THREE.TubeGeometry(stealthAntennaCurve, 10, 0.36, 6, false));

    // Open tapered translucent shimmer band for Stealth Worker camouflage sweep
    this.harvesterShimmerBandGeo = this.trackGeo(new THREE.CylinderGeometry(0.92, 1.0, 4.8, 28, 1, true));

    // Defensive Turret curved rear umbilical bio-conduit pipe (loops from rear amber sacs down into neck collar)
    const turretPipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-9.6, 0.2, 0),
      new THREE.Vector3(-12.8, -2.6, 0),
      new THREE.Vector3(-11.4, -6.2, 0),
      new THREE.Vector3(-7.4, -8.4, 0),
    ]);
    this.turretRearPipeGeo = this.trackGeo(new THREE.TubeGeometry(turretPipeCurve, 14, 1.45, 8, false));

    // Defensive Turret curved inward-hooking muzzle pincer jaw (extends +X, hooks toward -Y)
    const turretJawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(2.4, 0.45, 0),
      new THREE.Vector3(4.5, -0.35, 0),
      new THREE.Vector3(5.6, -1.75, 0),
    ]);
    this.turretJawGeo = this.trackGeo(new THREE.TubeGeometry(turretJawCurve, 10, 0.62, 6, false));

    // Defensive Turret curved lower tactile barb feeler under cannon throat
    const turretFeelerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1.8, -1.6, 0.7),
      new THREE.Vector3(4.0, -2.1, 1.1),
      new THREE.Vector3(5.7, -1.5, 0.8),
    ]);
    this.turretFeelerGeo = this.trackGeo(new THREE.TubeGeometry(turretFeelerCurve, 9, 0.42, 6, false));

    // Redesigned Turret Projectile: sculpted Bio-Amber Barbed Venom Bolt spearhead (oriented along +X)
    this.turretBoltCoreGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, -6.8),
          new THREE.Vector2(0.75, -4.4),
          new THREE.Vector2(1.45, -0.8),
          new THREE.Vector2(1.65, 2.2),
          new THREE.Vector2(0.95, 5.2),
          new THREE.Vector2(0.01, 8.2),
        ],
        8
      )
    );
    this.turretBoltCoreGeo.rotateZ(-Math.PI * 0.5);

    // Tapered glowing energy wake cone trailing along -X behind turret bolt
    this.turretBoltWakeGeo = this.trackGeo(new THREE.ConeGeometry(2.1, 17, 8, 1, true));
    this.turretBoltWakeGeo.rotateZ(Math.PI * 0.5);
    this.turretBoltWakeGeo.translate(-10.5, 0, 0);

    // Contrasting PBR Materials: glossy chitin (roughness 0.22-0.30) vs matte legs/soil (0.78-0.88)
    this.shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowTexture ?? null,
        color: contactShadowTexture ? 0xffffff : 0x050302,
        transparent: true,
        opacity: contactShadowTexture ? 0.62 : 0.35,
        depthWrite: false,
      })
    );

    this.matteLegMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261a14,
        roughness: 0.82,
        metalness: 0.08,
      })
    );

    this.obsidianChitinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x241d26,
        roughness: 0.24,
        metalness: 0.35,
      })
    );

    this.mandibleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4a373,
        roughness: 0.32,
        metalness: 0.42,
      })
    );

    this.eyeAmberMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.9,
        roughness: 0.15,
        metalness: 0.1,
      })
    );

    this.eyeCrimsonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff4d6d,
        emissive: 0xe11d48,
        emissiveIntensity: 1.15,
        roughness: 0.15,
        metalness: 0.1,
      })
    );

    this.acidGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x84cc16,
        emissive: 0x65a30d,
        emissiveIntensity: 0.85,
        roughness: 0.2,
        metalness: 0.08,
      })
    );

    this.fireEmissiveMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xea580c,
        emissiveIntensity: 1.3,
        roughness: 0.25,
        metalness: 0.18,
      })
    );

    this.goldTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0x92400e,
        emissiveIntensity: 0.28,
        roughness: 0.22,
        metalness: 0.78,
      })
    );

    this.foodNuggetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.25,
      })
    );

    this.selectionAllyMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );

    this.selectionGoldMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );

    this.hiveClayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b4730,
        roughness: 0.84,
        metalness: 0.05,
      })
    );

    this.hiveDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2e2124,
        roughness: 0.34,
        metalness: 0.28,
      })
    );

    this.mucusCoreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x9333ea,
        emissiveIntensity: 0.9,
        roughness: 0.22,
        metalness: 0.15,
      })
    );

    this.cyanStealthMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.85,
        roughness: 0.22,
        metalness: 0.2,
      })
    );

    this.stoneBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x454954,
        roughness: 0.86,
        metalness: 0.08,
      })
    );

    this.wingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9f99d,
        emissive: 0x4d7c0f,
        emissiveIntensity: 0.2,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      })
    );

    // Classic Queen full PBR texture pack (forged obsidian-steel, tergite bioluminescent gaster,
    // ribbed joints, engraved antique gold, striated bronze mandibles, faceted amber eyes/gems & veined wings)
    this.queenTexPack = createClassicQueenTexturePack(maxAnisotropy);

    this.queenArmorMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: this.queenTexPack ? 0xebe8e0 : 0x424c5e,
        map: this.queenTexPack?.armorAlbedo ?? null,
        bumpMap: this.queenTexPack?.armorBump ?? null,
        bumpScale: 0.52,
        roughnessMap: this.queenTexPack?.armorRoughness ?? null,
        roughness: this.queenTexPack ? 0.9 : 0.28,
        metalness: 0.72,
        clearcoat: 0.42,
        clearcoatRoughness: 0.24,
        emissive: 0x1b1916,
        emissiveIntensity: 0.32,
      })
    );

    this.queenArmorHighlightMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: this.queenTexPack ? 0xf5f2ea : 0x62708a,
        map: this.queenTexPack?.highlightAlbedo ?? null,
        bumpMap: this.queenTexPack?.highlightBump ?? null,
        bumpScale: 0.58,
        roughnessMap: this.queenTexPack?.highlightRoughness ?? null,
        roughness: this.queenTexPack ? 0.84 : 0.22,
        metalness: 0.8,
        clearcoat: 0.5,
        clearcoatRoughness: 0.18,
        emissive: 0x24211c,
        emissiveIntensity: 0.34,
      })
    );

    this.queenGasterMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: this.queenTexPack ? 0xf0ece3 : 0x3b4557,
        map: this.queenTexPack?.gasterAlbedo ?? null,
        bumpMap: this.queenTexPack?.gasterBump ?? null,
        bumpScale: 0.72,
        roughnessMap: this.queenTexPack?.gasterRoughness ?? null,
        roughness: this.queenTexPack ? 0.86 : 0.26,
        metalness: 0.66,
        clearcoat: 0.48,
        clearcoatRoughness: 0.2,
        emissive: this.queenTexPack ? 0xffb830 : 0x181614,
        emissiveMap: this.queenTexPack?.gasterEmissive ?? null,
        emissiveIntensity: this.queenTexPack ? 1.65 : 0.35,
      })
    );

    this.queenJointMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: this.queenTexPack ? 0xdad7cf : 0x262b36,
        map: this.queenTexPack?.jointAlbedo ?? null,
        bumpMap: this.queenTexPack?.jointBump ?? null,
        bumpScale: 0.52,
        roughnessMap: this.queenTexPack?.jointRoughness ?? null,
        roughness: this.queenTexPack ? 0.96 : 0.7,
        metalness: 0.26,
      })
    );

    this.queenGoldMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: this.queenTexPack ? 0xfff4d6 : 0xf2c15e,
        map: this.queenTexPack?.goldAlbedo ?? null,
        bumpMap: this.queenTexPack?.goldBump ?? null,
        bumpScale: 0.4,
        roughnessMap: this.queenTexPack?.goldRoughness ?? null,
        roughness: this.queenTexPack ? 0.78 : 0.22,
        metalness: 0.88,
        clearcoat: 0.35,
        clearcoatRoughness: 0.2,
        emissive: 0x8a510e,
        emissiveIntensity: 0.32,
      })
    );

    this.queenMandibleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: this.queenTexPack ? 0xfff2d8 : 0xc6964b,
        map: this.queenTexPack?.mandibleAlbedo ?? null,
        bumpMap: this.queenTexPack?.mandibleBump ?? null,
        bumpScale: 0.46,
        roughnessMap: this.queenTexPack?.mandibleRoughness ?? null,
        roughness: this.queenTexPack ? 0.88 : 0.36,
        metalness: 0.38,
        emissive: 0x3b240c,
        emissiveIntensity: 0.24,
      })
    );

    this.queenGemMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: this.queenTexPack?.gemAlbedo ?? null,
        bumpMap: this.queenTexPack?.gemBump ?? null,
        bumpScale: 0.46,
        emissive: 0xffb324,
        emissiveMap: this.queenTexPack?.gemEmissive ?? null,
        emissiveIntensity: 1.55,
        roughness: 0.16,
        metalness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      })
    );

    this.queenWingMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfff4de,
        map: this.queenTexPack?.wingAlbedo ?? null,
        bumpMap: this.queenTexPack?.wingBump ?? null,
        bumpScale: 0.34,
        roughnessMap: this.queenTexPack?.wingRoughness ?? null,
        roughness: this.queenTexPack ? 0.84 : 0.22,
        metalness: 0.1,
        clearcoat: 0.45,
        clearcoatRoughness: 0.18,
        emissive: 0x5c3c1e,
        emissiveIntensity: 0.24,
        transparent: true,
        opacity: 0.92,
        alphaTest: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // Harvest Nest (Nid de Récolte) procedural PBR textures & materials
    this.harvesterTexPack = createHarvestNestTexturePack(maxAnisotropy);

    // Resource Worker procedural stitched leather satchel & golden food nugget PBR materials
    this.workerTexPack = createResourceWorkerTexturePack(maxAnisotropy);

    // 6 bespoke botanical/fungal 3D food resource plants factory
    this.foodPlants = new FoodPlantModelFactory(this.shadowGeo, this.shadowMat);

    this.workerLeatherMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: this.workerTexPack ? 0xf5e8d8 : 0x855836,
        map: this.workerTexPack?.leatherAlbedo ?? null,
        bumpMap: this.workerTexPack?.leatherBump ?? null,
        bumpScale: 0.62,
        roughnessMap: this.workerTexPack?.leatherRoughness ?? null,
        roughness: this.workerTexPack ? 0.94 : 0.86,
        metalness: 0.04,
      })
    );

    this.workerStrapMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c381f,
        bumpMap: this.workerTexPack?.leatherBump ?? null,
        bumpScale: 0.4,
        roughness: 0.78,
        metalness: 0.06,
      })
    );

    this.workerFoodMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffe46b,
        map: this.workerTexPack?.foodAlbedo ?? null,
        bumpMap: this.workerTexPack?.foodBump ?? null,
        bumpScale: 0.45,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.92,
        roughness: 0.2,
        metalness: 0.12,
        clearcoat: 0.75,
        clearcoatRoughness: 0.14,
      })
    );

    this.workerEyeMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x262933,
        emissive: 0x3b2c1a,
        emissiveIntensity: 0.28,
        roughness: 0.12,
        metalness: 0.55,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
      })
    );

    this.workerCavityMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x24140a,
        roughness: 0.96,
        metalness: 0.02,
      })
    );

    this.harvesterArmorMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: this.harvesterTexPack ? 0xebeef2 : 0x3b424d,
        map: this.harvesterTexPack?.chitinAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.chitinBump ?? null,
        bumpScale: 0.68,
        roughnessMap: this.harvesterTexPack?.chitinRoughness ?? null,
        roughness: this.harvesterTexPack ? 0.88 : 0.34,
        metalness: 0.62,
        clearcoat: 0.34,
        clearcoatRoughness: 0.28,
        emissive: 0x161920,
        emissiveIntensity: 0.22,
      })
    );

    this.harvesterClayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: this.harvesterTexPack ? 0xf2e4cf : 0x7d6247,
        map: this.harvesterTexPack?.clayAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.clayBump ?? null,
        bumpScale: 0.55,
        roughnessMap: this.harvesterTexPack?.clayRoughness ?? null,
        roughness: this.harvesterTexPack ? 0.96 : 0.85,
        metalness: 0.08,
      })
    );

    this.harvesterWindowBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.harvesterTexPack?.windowAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.windowBump ?? null,
        bumpScale: 0.42,
        emissive: 0xffb324,
        emissiveMap: this.harvesterTexPack?.windowEmissive ?? null,
        emissiveIntensity: 1.45,
        roughness: 0.38,
        metalness: 0.16,
      })
    );

    this.harvesterNectarBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff3d4,
        map: this.harvesterTexPack?.nectarAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.nectarBump ?? null,
        bumpScale: 0.48,
        emissive: 0xffa61a,
        emissiveMap: this.harvesterTexPack?.nectarEmissive ?? null,
        emissiveIntensity: 1.38,
        roughness: 0.24,
        metalness: 0.12,
      })
    );

    this.harvesterDarkCavityMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x110d0b,
        roughness: 0.94,
        metalness: 0.05,
      })
    );

    this.harvesterBronzeTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9c7448,
        roughness: 0.42,
        metalness: 0.54,
        emissive: 0x3b250e,
        emissiveIntensity: 0.22,
      })
    );

    // Defensive Turret organic earthy-brown ribbed bio-cannon barrel & glowing golden-amber sacs/vents
    this.turretBarrelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x865d4d,
        map: this.harvesterTexPack?.clayAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.clayBump ?? null,
        bumpScale: 0.46,
        roughness: 0.52,
        metalness: 0.14,
        emissive: 0x2a140b,
        emissiveIntensity: 0.2,
      })
    );

    this.turretSacBaseMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffd561,
        map: this.harvesterTexPack?.nectarAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.nectarBump ?? null,
        bumpScale: 0.35,
        emissive: 0xf59e0b,
        emissiveMap: this.harvesterTexPack?.nectarEmissive ?? null,
        emissiveIntensity: 1.0,
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
      })
    );

    this.turretVentBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe27a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.24,
        metalness: 0.12,
      })
    );

    this.turretBoltCoreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.35,
        roughness: 0.14,
        metalness: 0.12,
      })
    );

    this.turretBoltTipMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfde047,
        emissiveIntensity: 2.8,
        roughness: 0.1,
        metalness: 0.05,
      })
    );

    this.turretBoltWakeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    // Redesigned Spitter Acid Spit & Heavy Artillery Acid Mortar shared PBR materials
    this.acidProjCoreMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd9f99d,
        emissive: 0x84cc16,
        emissiveIntensity: 1.15,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    this.acidProjDropletMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xa3e635,
        emissiveIntensity: 1.05,
        roughness: 0.18,
        metalness: 0.04,
      })
    );
    this.acidProjWakeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa3e635,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.acidProjHeavyCoreMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfde047,
        emissive: 0x65a30d,
        emissiveIntensity: 1.25,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    this.acidProjHeavyWakeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.66,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    // Support Bastion & Viscous Bio-Link shared geometries & golden-amber resin materials
    this.supportFeederTubeGeo = this.trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(12.2, 11.4, 0),
          new THREE.Vector3(16.6, 10.6, 0.4),
          new THREE.Vector3(20.6, 6.8, 0.9),
          new THREE.Vector3(22.8, 1.2, 1.1),
        ]),
        12,
        1.15,
        7,
        false
      )
    );

    this.supportClawGeo = this.trackGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(5.6, 0.0, 0),
          new THREE.Vector3(7.6, 3.6, 0),
          new THREE.Vector3(6.8, 8.8, 0),
          new THREE.Vector3(4.1, 13.0, 0),
        ]),
        12,
        1.18,
        6,
        false
      )
    );

    this.supportCrystalGeo = this.trackGeo(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.01, -1.0),
          new THREE.Vector2(0.68, -0.78),
          new THREE.Vector2(1.0, -0.22),
          new THREE.Vector2(0.92, 0.36),
          new THREE.Vector2(0.54, 0.82),
          new THREE.Vector2(0.01, 1.12),
        ],
        8
      )
    );

    this.supportResinBaseMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf7b93b,
        map: this.harvesterTexPack?.nectarAlbedo ?? null,
        bumpMap: this.harvesterTexPack?.nectarBump ?? null,
        bumpScale: 0.32,
        emissive: 0xd97706,
        emissiveIntensity: 0.82,
        roughness: 0.16,
        metalness: 0.06,
        clearcoat: 0.86,
        clearcoatRoughness: 0.12,
      })
    );

    this.supportCrystalBaseMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffe47a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
        flatShading: true,
      })
    );

    this.supportGrilleBaseMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffd76a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.24,
        metalness: 0.12,
      })
    );
  }

  private createQueenWingGeometry(): THREE.ShapeGeometry {
    // Wing blade in XY plane: root at (0, 0), sweeping to tip at (-1, 0), normalized UVs [0..1]
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.04);
    shape.bezierCurveTo(-0.22, 0.17, -0.62, 0.21, -0.94, 0.11);
    shape.bezierCurveTo(-1.02, 0.06, -1.01, -0.04, -0.91, -0.10);
    // Subtle organic notched trailing edge matching reference sheet
    shape.bezierCurveTo(-0.74, -0.17, -0.56, -0.13, -0.46, -0.17);
    shape.bezierCurveTo(-0.28, -0.19, -0.12, -0.11, 0, -0.04);
    shape.closePath();

    const geo = new THREE.ShapeGeometry(shape, 18);
    // Normalize UVs so u=0 at wing root (x=0), u=1 at tip (x=-1), v=0..1 across chord
    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      uvs[i * 2] = THREE.MathUtils.clamp(-x, 0, 1);
      uvs[i * 2 + 1] = THREE.MathUtils.clamp((y + 0.22) / 0.44, 0, 1);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    // Lay flat in XZ plane initially (leading edge along -X, width along Z)
    geo.rotateX(-Math.PI * 0.5);
    geo.computeVertexNormals();
    return geo;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private getChitinMaterial(hex: number, roughness = 0.26, metalness = 0.28, emissive = 0x000000, opacity = 1): THREE.MeshStandardMaterial {
    const key = `${hex}_${roughness}_${metalness}_${emissive}_${opacity}`;
    let mat = this.dynamicMatCache.get(key);
    if (!mat) {
      mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness,
          metalness,
          emissive,
          emissiveIntensity: emissive ? 0.55 : 0,
          transparent: opacity < 1,
          opacity,
        })
      );
      this.dynamicMatCache.set(key, mat);
    }
    return mat;
  }

  /**
   * Optional runtime GLB loader hook: lets users load custom `.glb` models from a blob URL
   * or hosted asset path without ever triggering 404 requests on startup.
   */
  public async loadCustomGlb(key: string, url: string, targetHeight = 28): Promise<void> {
    const gltf = await this.gltfLoader.loadAsync(url);
    const scene = gltf.scene;
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const scale = targetHeight / maxDim;
    scene.scale.setScalar(scale);
    scene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    const wrapper = new THREE.Group();
    wrapper.add(scene);
    this.customGlbTemplates.set(key, wrapper);
  }

  private addArticulatedLegs(
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    pairOffsetsX: number[],
    legLength: number,
    spreadZ: number,
    thickness: number,
    mat: THREE.Material,
    castShadow: boolean
  ) {
    pairOffsetsX.forEach((ox, idx) => {
      const fan = (idx - (pairOffsetsX.length - 1) * 0.5) * 0.34;
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(this.legGeo, mat);
        leg.scale.set(thickness, legLength, thickness);
        leg.position.set(ox, legLength * 0.42, side * spreadZ);
        leg.rotation.x = side * 0.92;
        leg.rotation.z = fan;
        // Skip shadow casting on thin capsule legs (grounded contact disc handles leg grounding cleanly)
        leg.castShadow = false;
        if (side < 0) leftLegs.add(leg);
        else rightLegs.add(leg);
      }
    });
  }

  /**
   * Creates a composite 9-12 part 3D Ant model grounded at Y = 0 facing +X.
   */
  public createAntRig(
    caste: AntCaste,
    queenType: QueenType = 'standard',
    team: string = 'red',
    isCloaked: boolean = false,
    castShadow: boolean = true
  ): AnimatedAntRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const leftLegs = new THREE.Group();
    const rightLegs = new THREE.Group();
    const mandibles = new THREE.Group();
    bodyPivot.add(leftLegs, rightLegs, mandibles);
    root.add(bodyPivot);

    const isFire = queenType === 'fire' && (caste === 'queen' || caste === 'titan');
    const palette = TEAM_HEX[isFire ? 'fire' : team] ?? TEAM_HEX.red;

    // Caste proportions & silhouettes (scaled for bold StarCraft-II RTS readability)
    const scaleByCaste: Record<AntCaste, number> = {
      worker: 0.9,
      temp_guard: 0.98,
      soldier: 1.2,
      spitter: 1.18,
      titan: 1.85,
      queen: 2.1,
    };
    const s = scaleByCaste[caste] ?? 1.0;
    const opacity = isCloaked ? 0.48 : 1.0;

    // Contact shadow disc grounded at Y = 0.25
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(16 * s);
    shadow.position.y = 0.25;
    root.add(shadow);

    // Selection ring at Y = 0.55
    const selectionRing = new THREE.Mesh(
      this.unitSelGeo,
      caste === 'queen' ? this.selectionGoldMat : this.selectionAllyMat
    );
    selectionRing.scale.setScalar(18 * s);
    selectionRing.position.y = 0.55;
    selectionRing.visible = false;
    root.add(selectionRing);

    // If a custom GLB was loaded by the user for this caste, clone it inside bodyPivot
    const customGlb = this.customGlbTemplates.get(isFire ? `${caste}_fire` : caste);
    if (customGlb) {
      const clone = customGlb.clone(true);
      bodyPivot.add(clone);
      const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
      foodCarryMesh.scale.setScalar(4.2 * s);
      foodCarryMesh.position.set(14 * s, 9 * s, 0);
      foodCarryMesh.visible = false;
      bodyPivot.add(foodCarryMesh);
      return {
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        foodCarryMesh,
        caste,
        queenType,
        teamColorKey: isFire ? 'fire' : team,
        isCloaked,
      };
    }

    // Custom sculpted armored sovereign model for the Classic Queen (Reine Classique)
    if (caste === 'queen' && !isFire) {
      return this.buildClassicQueenRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        team,
        isCloaked,
        castShadow
      );
    }

    // Custom sculpted armored Resource Worker (Ouvrière de Ressource) with stitched back food satchel
    if (caste === 'worker') {
      return this.buildResourceWorkerRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        team,
        isCloaked,
        castShadow
      );
    }

    // Custom sculpted armored Soldier ("Soldat") faithful to turnaround sheet
    if (caste === 'soldier') {
      return this.buildSoldierRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        team,
        isCloaked,
        castShadow
      );
    }

    // Custom sculpted colossal Titan ("Titan - Apex Colossus") faithful to turnaround sheet
    if (caste === 'titan') {
      return this.buildTitanRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        queenType,
        team,
        isCloaked,
        castShadow
      );
    }

    // Custom sculpted Spitter ("Cracheur" Form 1 & "Artilleur Lourd" Form 2 + Mutation Egg Cocoon)
    if (caste === 'spitter') {
      return this.buildSpitterRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        queenType,
        team,
        isCloaked,
        castShadow
      );
    }

    // Custom sculpted Explosive Larva / Chancre ("Larve Explosive", temp_guard) matching 1798628078013_9c156010.jpg
    if (caste === 'temp_guard') {
      return this.buildExplosiveLarvaRig(
        root,
        bodyPivot,
        leftLegs,
        rightLegs,
        mandibles,
        selectionRing,
        shadow,
        queenType,
        team,
        isCloaked,
        castShadow
      );
    }

    // Caste-specific primary chitin finish (Fire Queen fallback path)
    const primaryColor = palette.primary;
    const accentColor = palette.trim;
    const emissiveColor = 0x000000;

    const chitinMat = this.getChitinMaterial(primaryColor, 0.24, 0.34, emissiveColor, opacity);
    const trimMat = this.getChitinMaterial(accentColor, 0.28, 0.52, isFire ? 0xc2410c : 0x000000, opacity);
    const legMat = isCloaked ? this.getChitinMaterial(0x164e63, 0.72, 0.15, 0x0e7490, 0.5) : this.matteLegMat;

    const bodyY = 7.4 * s;

    // 1. Gaster (segmented abdomen - rear along -X)
    const gaster = new THREE.Mesh(this.gasterGeo, chitinMat);
    const gasterScaleX = caste === 'queen' ? 9.5 * s : 6.6 * s;
    const gasterScaleYZ = caste === 'queen' ? 6.8 * s : 4.7 * s;
    gaster.scale.set(gasterScaleX, gasterScaleYZ, gasterScaleYZ);
    gaster.position.set(-9.2 * s, bodyY + 1.2 * s, 0);
    gaster.rotation.z = -0.18;
    gaster.castShadow = castShadow;
    gaster.receiveShadow = true;
    bodyPivot.add(gaster);

    // 2. Gaster carapace stripe band (secondary read)
    const band = new THREE.Mesh(this.ringGeo, isFire ? this.fireEmissiveMat : trimMat);
    band.scale.set(gasterScaleYZ * 0.92, gasterScaleYZ * 0.92, gasterScaleYZ * 0.55);
    band.rotation.y = Math.PI * 0.5;
    band.position.set(-9.2 * s, bodyY + 1.3 * s, 0);
    bodyPivot.add(band);

    // 3. Thorax (midsection)
    const thorax = new THREE.Mesh(this.sphereGeo, this.obsidianChitinMat);
    thorax.scale.set(5.4 * s, 4.1 * s, 4.2 * s);
    thorax.position.set(0.2 * s, bodyY, 0);
    thorax.castShadow = castShadow;
    thorax.receiveShadow = true;
    bodyPivot.add(thorax);

    // 4. Dorsal armor shield plate on thorax
    const dorsalPlate = new THREE.Mesh(this.sphereGeo, chitinMat);
    dorsalPlate.scale.set(4.8 * s, 2.3 * s, 4.6 * s);
    dorsalPlate.position.set(0.6 * s, bodyY + 2.5 * s, 0);
    dorsalPlate.castShadow = castShadow;
    bodyPivot.add(dorsalPlate);

    // 5. Head (+X front)
    const head = new THREE.Mesh(this.sphereGeo, chitinMat);
    head.scale.set(4.5 * s, 3.8 * s, 4.3 * s);
    head.position.set(7.6 * s, bodyY + 1.0 * s, 0);
    head.castShadow = castShadow;
    head.receiveShadow = true;
    bodyPivot.add(head);

    // 6-7. Compound Eyes (accent detail)
    const eyeMat = isFire ? this.eyeCrimsonMat : this.eyeAmberMat;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.sphereGeo, eyeMat);
      eye.scale.set(1.25 * s, 1.1 * s, 1.05 * s);
      eye.position.set(9.8 * s, bodyY + 2.1 * s, side * 2.9 * s);
      bodyPivot.add(eye);
    }

    // 8-9. Mandibles (animated pincers)
    mandibles.position.set(11.0 * s, bodyY + 0.1 * s, 0);
    const jawScale = caste === 'queen' ? 1.25 : 0.9;
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.mandibleGeo, isFire ? this.fireEmissiveMat : this.mandibleMat);
      jaw.scale.set(2.8 * s * jawScale, 5.2 * s * jawScale, 2.2 * s);
      jaw.position.set(2.0 * s * jawScale, 0, side * 2.1 * s);
      jaw.rotation.z = -Math.PI * 0.5;
      jaw.rotation.y = side * -0.34;
      jaw.castShadow = false;
      mandibles.add(jaw);
    }

    // 10-11. Antennae
    for (const side of [-1, 1]) {
      const ant = new THREE.Mesh(this.antennaGeo, legMat);
      ant.scale.set(2.2 * s, 6.2 * s, 2.2 * s);
      ant.position.set(10.8 * s, bodyY + 4.0 * s, side * 2.1 * s);
      ant.rotation.z = -0.68;
      ant.rotation.x = side * 0.42;
      bodyPivot.add(ant);
    }

    // 12. Articulated 6 legs (grouped left/right for stride animation)
    this.addArticulatedLegs(
      leftLegs,
      rightLegs,
      [-3.8 * s, 0.4 * s, 4.4 * s],
      6.4 * s,
      5.8 * s,
      2.3 * s,
      legMat,
      castShadow
    );

    // Caste hero landmarks & crowns
    let crownOrGlow: THREE.Object3D | undefined;
    if (caste === 'queen') {
      const crown = new THREE.Group();
      crown.position.set(6.8 * s, bodyY + 4.9 * s, 0);
      const crownMat = isFire ? this.fireEmissiveMat : this.goldTrimMat;
      for (let i = -1; i <= 1; i++) {
        const spire = new THREE.Mesh(this.spikeGeo, crownMat);
        spire.scale.set(2.2 * s, (i === 0 ? 4.8 : 3.5) * s, 2.2 * s);
        spire.position.set(i === 0 ? 0.5 * s : -0.6 * s, (i === 0 ? 2.2 : 1.5) * s, i * 2.4 * s);
        spire.rotation.x = i * 0.22;
        crown.add(spire);
      }
      bodyPivot.add(crown);
      crownOrGlow = crown;
    }

    // Carried food nugget between mandibles (shown dynamically)
    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.scale.setScalar(3.8 * s);
    foodCarryMesh.position.set(14.5 * s, bodyY + 0.8 * s, 0);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      crownOrGlow,
      caste,
      queenType,
      teamColorKey: isFire ? 'fire' : team,
      isCloaked,
    };
  }

  /**
   * Creates distinct 6-12 part 3D models for all 7 Enemy Predator species.
   */
  public createEnemyRig(type: EnemyType, castShadow: boolean = true): AnimatedEnemyRig {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    const leftLegs = new THREE.Group();
    const rightLegs = new THREE.Group();
    bodyPivot.add(leftLegs, rightLegs);
    root.add(bodyPivot);

    const scaleMap: Record<EnemyType, number> = {
      termite: 0.92,
      spider: 1.15,
      centipede: 1.18,
      spitter_bug: 1.12,
      beetle_boss: 2.05,
      mantis_boss: 1.95,
      termite_queen: 2.35,
    };
    const s = scaleMap[type] ?? 1.0;

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.setScalar(17 * s);
    shadow.position.y = 0.24;
    root.add(shadow);

    const customGlb = this.customGlbTemplates.get(`enemy_${type}`);
    if (customGlb) {
      bodyPivot.add(customGlb.clone(true));
      return { root, bodyPivot, leftLegs, rightLegs, type };
    }

    const bodyY = 7.2 * s;
    let wingsOrAccent: THREE.Object3D | undefined;

    if (type === 'spider') {
      const bodyMat = this.getChitinMaterial(0x1f1924, 0.22, 0.3);
      const stripeMat = this.getChitinMaterial(0xbe123c, 0.35, 0.2, 0x881337);
      const abdomen = new THREE.Mesh(this.sphereGeo, bodyMat);
      abdomen.scale.set(7.4 * s, 6.4 * s, 6.8 * s);
      abdomen.position.set(-6.8 * s, bodyY + 2.4 * s, 0);
      abdomen.castShadow = castShadow;
      bodyPivot.add(abdomen);

      const hourglass = new THREE.Mesh(this.crystalGeo, stripeMat);
      hourglass.scale.set(3.2 * s, 1.4 * s, 2.6 * s);
      hourglass.position.set(-6.8 * s, bodyY + 8.1 * s, 0);
      bodyPivot.add(hourglass);

      const cephalo = new THREE.Mesh(this.sphereGeo, bodyMat);
      cephalo.scale.set(5.4 * s, 4.0 * s, 5.2 * s);
      cephalo.position.set(3.2 * s, bodyY + 0.8 * s, 0);
      cephalo.castShadow = castShadow;
      bodyPivot.add(cephalo);

      // 4 glowing red spider eyes
      for (const zOff of [-2.4, -0.85, 0.85, 2.4]) {
        const eye = new THREE.Mesh(this.sphereGeo, this.eyeCrimsonMat);
        eye.scale.setScalar(1.05 * s);
        eye.position.set(7.8 * s, bodyY + 1.8 * s, zOff * s);
        bodyPivot.add(eye);
      }

      // 8 splayed spider legs
      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-4.2 * s, -0.6 * s, 2.8 * s, 6.0 * s],
        9.4 * s,
        8.2 * s,
        1.9 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'centipede') {
      const segMat = this.getChitinMaterial(0x9f1239, 0.24, 0.35);
      const plateMat = this.getChitinMaterial(0xd97706, 0.3, 0.45);
      const segX = [-12.5, -7.2, -1.8, 3.6, 8.8];
      segX.forEach((ox, idx) => {
        const seg = new THREE.Mesh(this.sphereGeo, idx % 2 === 0 ? segMat : plateMat);
        const taper = idx === 0 || idx === segX.length - 1 ? 0.82 : 1.0;
        seg.scale.set(4.1 * s * taper, 3.2 * s * taper, 4.4 * s * taper);
        seg.position.set(ox * s, bodyY * 0.78, 0);
        seg.castShadow = castShadow;
        bodyPivot.add(seg);
      });
      for (const side of [-1, 1]) {
        const fang = new THREE.Mesh(this.mandibleGeo, this.mandibleMat);
        fang.scale.set(2.4 * s, 5.6 * s, 2.0 * s);
        fang.position.set(13.2 * s, bodyY * 0.75, side * 2.4 * s);
        fang.rotation.z = -Math.PI * 0.5;
        fang.rotation.y = side * -0.45;
        bodyPivot.add(fang);
      }
      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        segX.map((x) => x * s),
        5.5 * s,
        5.8 * s,
        1.7 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'beetle_boss') {
      const armorMat = this.getChitinMaterial(0x1e3a8a, 0.18, 0.65);
      const hornMat = this.getChitinMaterial(0xb45309, 0.28, 0.58);
      const elytra = new THREE.Mesh(this.sphereGeo, armorMat);
      elytra.scale.set(11.5 * s, 7.6 * s, 8.8 * s);
      elytra.position.set(-2.5 * s, bodyY + 3.2 * s, 0);
      elytra.castShadow = castShadow;
      bodyPivot.add(elytra);

      const pronotum = new THREE.Mesh(this.sphereGeo, this.obsidianChitinMat);
      pronotum.scale.set(6.4 * s, 5.6 * s, 7.0 * s);
      pronotum.position.set(6.8 * s, bodyY + 1.8 * s, 0);
      pronotum.castShadow = castShadow;
      bodyPivot.add(pronotum);

      // Towering Rhinoceros Beetle Horn
      const horn = new THREE.Mesh(this.spikeGeo, hornMat);
      horn.scale.set(4.5 * s, 11.5 * s, 4.5 * s);
      horn.position.set(14.5 * s, bodyY + 5.8 * s, 0);
      horn.rotation.z = -0.82;
      horn.castShadow = castShadow;
      bodyPivot.add(horn);

      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(this.sphereGeo, this.eyeCrimsonMat);
        eye.scale.setScalar(1.6 * s);
        eye.position.set(11.0 * s, bodyY + 2.8 * s, side * 4.4 * s);
        bodyPivot.add(eye);
      }

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-6.0 * s, 0.5 * s, 6.2 * s],
        7.8 * s,
        8.6 * s,
        3.2 * s,
        this.matteLegMat,
        castShadow
      );
    } else if (type === 'mantis_boss') {
      const greenMat = this.getChitinMaterial(0x15803d, 0.24, 0.32);
      const bladeMat = this.getChitinMaterial(0xfacc15, 0.22, 0.58);
      const abdomen = new THREE.Mesh(this.gasterGeo, greenMat);
      abdomen.scale.set(9.2 * s, 4.6 * s, 5.2 * s);
      abdomen.position.set(-7.5 * s, bodyY + 2.0 * s, 0);
      abdomen.castShadow = castShadow;
      bodyPivot.add(abdomen);

      const thorax = new THREE.Mesh(this.cylGeo, greenMat);
      thorax.scale.set(3.2 * s, 11.0 * s, 3.2 * s);
      thorax.position.set(3.4 * s, bodyY + 4.8 * s, 0);
      thorax.rotation.z = -0.68;
      thorax.castShadow = castShadow;
      bodyPivot.add(thorax);

      const head = new THREE.Mesh(this.crystalGeo, greenMat);
      head.scale.set(3.6 * s, 3.0 * s, 4.6 * s);
      head.position.set(8.6 * s, bodyY + 9.2 * s, 0);
      bodyPivot.add(head);

      // Twin Scythe Raptorial Blades
      for (const side of [-1, 1]) {
        const scythe = new THREE.Mesh(this.spikeGeo, bladeMat);
        scythe.scale.set(2.8 * s, 11.2 * s, 1.8 * s);
        scythe.position.set(11.6 * s, bodyY + 4.5 * s, side * 5.2 * s);
        scythe.rotation.z = -1.2;
        scythe.castShadow = castShadow;
        bodyPivot.add(scythe);
      }

      // Translucent Mantis Wings (animated flutter)
      const wings = new THREE.Group();
      wings.position.set(-1.0 * s, bodyY + 5.8 * s, 0);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(this.boxGeo, this.wingMat);
        wing.scale.set(13.5 * s, 0.4 * s, 5.4 * s);
        wing.position.set(-5.0 * s, 0, side * 4.0 * s);
        wing.rotation.y = side * 0.25;
        wings.add(wing);
      }
      bodyPivot.add(wings);
      wingsOrAccent = wings;

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-6.5 * s, -1.0 * s, 4.2 * s],
        8.6 * s,
        7.5 * s,
        2.4 * s,
        greenMat,
        castShadow
      );
    } else {
      // Termite, Spitter Bug, Termite Queen (ivory/amber or toxic green silhouettes)
      const isSpitterBug = type === 'spitter_bug';
      const isQueen = type === 'termite_queen';
      const mainHex = isSpitterBug ? 0x1e3a2f : isQueen ? 0xd6b78c : 0xc9a87c;
      const headHex = isSpitterBug ? 0x14532d : 0x7c2d12;
      const mainMat = this.getChitinMaterial(mainHex, 0.34, 0.16);
      const headMat = this.getChitinMaterial(headHex, 0.24, 0.32);

      const abd = new THREE.Mesh(this.gasterGeo, isSpitterBug ? this.acidGlowMat : mainMat);
      abd.scale.set((isQueen ? 11.8 : 7.4) * s, (isQueen ? 7.8 : 5.4) * s, (isQueen ? 7.8 : 5.4) * s);
      abd.position.set(-8.0 * s, bodyY + 1.4 * s, 0);
      abd.castShadow = castShadow;
      bodyPivot.add(abd);

      const thorax = new THREE.Mesh(this.sphereGeo, mainMat);
      thorax.scale.set(4.8 * s, 3.8 * s, 4.2 * s);
      thorax.position.set(1.2 * s, bodyY, 0);
      thorax.castShadow = castShadow;
      bodyPivot.add(thorax);

      const head = new THREE.Mesh(this.sphereGeo, headMat);
      head.scale.set(5.2 * s, 4.2 * s, 4.8 * s);
      head.position.set(7.6 * s, bodyY + 0.8 * s, 0);
      head.castShadow = castShadow;
      bodyPivot.add(head);

      for (const side of [-1, 1]) {
        const jaw = new THREE.Mesh(this.mandibleGeo, this.obsidianChitinMat);
        jaw.scale.set(2.4 * s, 4.8 * s, 2.0 * s);
        jaw.position.set(12.2 * s, bodyY + 0.3 * s, side * 2.1 * s);
        jaw.rotation.z = -Math.PI * 0.5;
        jaw.rotation.y = side * -0.3;
        bodyPivot.add(jaw);

        const eye = new THREE.Mesh(this.sphereGeo, isSpitterBug ? this.acidGlowMat : this.eyeCrimsonMat);
        eye.scale.setScalar(1.25 * s);
        eye.position.set(10.0 * s, bodyY + 2.2 * s, side * 3.0 * s);
        bodyPivot.add(eye);
      }

      if (isQueen) {
        const crown = new THREE.Mesh(this.ringGeo, this.goldTrimMat);
        crown.scale.setScalar(4.4 * s);
        crown.rotation.x = Math.PI * 0.5;
        crown.position.set(7.5 * s, bodyY + 5.2 * s, 0);
        bodyPivot.add(crown);
        wingsOrAccent = crown;
      }

      this.addArticulatedLegs(
        leftLegs,
        rightLegs,
        [-4.2 * s, 0.8 * s, 4.8 * s],
        6.2 * s,
        5.8 * s,
        2.2 * s,
        this.matteLegMat,
        castShadow
      );
    }

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      wingsOrAccent,
      type,
    };
  }

  /**
   * Creates monumental 5-11 part 3D Colony Buildings grounded flush at Y = 0.
   */
  public createBuildingRig(
    type: BuildingType,
    tileWidth: number,
    tileHeight: number,
    team: string = 'red',
    queenType: QueenType = 'standard',
    castShadow: boolean = true
  ): AnimatedBuildingRig {
    const root = new THREE.Group();
    const palette = TEAM_HEX[queenType === 'fire' ? 'fire' : team] ?? TEAM_HEX.red;
    const teamMat = this.getChitinMaterial(palette.primary, 0.28, 0.38);
    const accentMat = this.getChitinMaterial(palette.trim, 0.24, 0.55, palette.glow);

    const footprintRadius = Math.max(tileWidth, tileHeight) * 26;

    // Grounded contact shadow disc
    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.scale.set(tileWidth * 32, tileHeight * 32, 1);
    shadow.position.y = 0.3;
    root.add(shadow);

    // Selection ring
    const selectionRing = new THREE.Mesh(this.bldgSelGeo, this.selectionGoldMat);
    selectionRing.scale.set(tileWidth * 30, tileHeight * 30, 1);
    selectionRing.position.y = 0.7;
    selectionRing.visible = false;
    root.add(selectionRing);

    const customGlb = this.customGlbTemplates.get(`building_${type}`);
    if (customGlb) {
      root.add(customGlb.clone(true));
      return { root, selectionRing, type, teamColorKey: team };
    }

    let turretHead: THREE.Group | undefined;
    let pulseCore: THREE.Object3D | undefined;
    let stealthRing: THREE.Object3D | undefined;
    let siphonSpire: THREE.Object3D | undefined;
    let slowAuraRing: THREE.Mesh | undefined;

    let harvestNest: HarvestNestRigParts | undefined;
    let defensiveTurret: DefensiveTurretRigParts | undefined;
    let supportBastion: SupportBastionRigParts | undefined;
    let storageDepot: StorageDepotRigParts | undefined;
    let soldierChamber: SoldierChamberRigParts | undefined;
    let spitterDen: SpitterDenRigParts | undefined;
    let mucusDiffuser: MucusDiffuserRigParts | undefined;
    let titanChamber: TitanChamberRigParts | undefined;
    let defenseNest: DefenseNestRigParts | undefined;

    if (type === 'harvester') {
      const built = this.buildHarvestNestHierarchy(root, teamMat, castShadow);
      harvestNest = built.harvestNest;
      pulseCore = built.pulseCore;
    } else if (type === 'mucus_spreader') {
      const built = this.buildMucusDiffuserHierarchy(root, castShadow);
      mucusDiffuser = built.mucusDiffuser;
      pulseCore = built.pulseCore;
    } else if (type === 'storage_depot') {
      const built = this.buildStorageDepotHierarchy(root, castShadow);
      storageDepot = built.storageDepot;
      pulseCore = built.pulseCore;
    } else if (type === 'support_bastion') {
      const built = this.buildSupportBastionHierarchy(root, castShadow);
      supportBastion = built.supportBastion;
      pulseCore = built.pulseCore;
    } else if (type === 'defense_nest') {
      // Bespoke sculpted 3D Defense Nest ("Nid de Défense", 1x1) matching 1798628080042_b5bdc8fb.jpg
      const built = this.buildDefenseNestHierarchy(root, castShadow);
      defenseNest = built.defenseNest;
      slowAuraRing = built.defenseNest.slowAuraRing;
      pulseCore = built.pulseCore;
    } else if (type === 'turret') {
      const built = this.buildDefensiveTurretHierarchy(root, teamMat, castShadow);
      defensiveTurret = built.defensiveTurret;
      turretHead = built.defensiveTurret.headPivot;
      pulseCore = built.pulseCore;
    } else if (type === 'soldier_chamber') {
      const built = this.buildSoldierChamberHierarchy(root, castShadow);
      soldierChamber = built.soldierChamber;
      pulseCore = built.pulseCore;
    } else if (type === 'spitter_den') {
      const built = this.buildSpitterDenHierarchy(root, castShadow);
      spitterDen = built.spitterDen;
      pulseCore = built.pulseCore;
    } else {
      // titan_chamber (2x2 Monumental Titan Fortress matching 1798626339815_51eb55ff.jpg)
      const built = this.buildTitanChamberHierarchy(root, queenType, castShadow);
      titanChamber = built.titanChamber;
      pulseCore = built.pulseCore;
    }

    // Integrated Connected-Building Design Variant: sculpted armored Bio-Link Receptor Dock
    // (hidden by default; shown & oriented toward the linked Support Bastion when connected!)
    const dockRadius =
      type === 'turret'
        ? 19.2
        : type === 'harvester'
          ? 22.0
          : type === 'titan_chamber'
            ? 46.0
            : type === 'spitter_den'
              ? 26.0
              : Math.max(20.5, footprintRadius * 0.84);
    const supportDock =
      type !== 'support_bastion'
        ? this.buildBuildingSupportDock(root, type, dockRadius, castShadow)
        : undefined;

    return {
      root,
      turretHead,
      defensiveTurret,
      supportBastion,
      storageDepot,
      soldierChamber,
      spitterDen,
      mucusDiffuser,
      titanChamber,
      defenseNest,
      supportDock,
      pulseCore,
      stealthRing,
      siphonSpire,
      slowAuraRing,
      harvestNest,
      selectionRing,
      type,
      teamColorKey: team,
    };
  }

  /**
   * Builds the 3D Defensive Turret ("Tourelle de Défense") faithful to the 8-view turnaround sheet:
   *  - Static fortified clay-stone base with 4 recessed arched tunnel portals, stepped stairs,
   *    flanking twin slit windows, and 4 diagonal dark forged-chitin spiked buttress fins
   *  - Tapered central tower shaft clad in 4 serrated chitin corner spine columns, 5 tiers of
   *    glowing warm golden-amber louver vents, and a ribbed rear bio-conduit riser
   *  - Rotating hooded spiked carapace turret head with twin crescent spiked cheek shields,
   *    twin plump glowing rear golden-amber bio-sacs + curved umbilical feeder pipe, and a
   *    recoiling ribbed organic bio-cannon barrel with 4 articulated curved muzzle pincer fangs
   *    + twin lower feeler barbs + golden-amber muzzle flash VFX.
   */
  private buildDefensiveTurretHierarchy(
    root: THREE.Group,
    teamMat: THREE.MeshStandardMaterial,
    castShadow: boolean
  ): {
    defensiveTurret: DefensiveTurretRigParts;
    pulseCore: THREE.Object3D;
  } {
    // Per-rig cloned glowing materials so each turret can flare independently on attack
    // (disposed cleanly in ThreeWorldRenderer.disposeBuildingRigOverrides)
    const sacMat = this.turretSacBaseMat.clone();
    const ventMat = this.turretVentBaseMat.clone();
    const muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xffd65c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc845,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const jawMat = this.queenMandibleMat;

    // -------------------------------------------------------------------------
    // 1. STAGE 1 — STATIC FORTIFIED CLAY-STONE FOUNDATION (Y = 0 .. 14.5)
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    root.add(foundationGroup);

    // Broad octagonal masonry plinth foundation
    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(22.5, 13.5, 22.5);
    plinth.position.y = 6.75;
    plinth.rotation.y = Math.PI / 8;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    // Stepped lower stone apron rim
    const apron = new THREE.Mesh(this.cylGeo, clayMat);
    apron.scale.set(24.6, 3.2, 24.6);
    apron.position.y = 1.6;
    apron.rotation.y = Math.PI / 8;
    apron.receiveShadow = true;
    foundationGroup.add(apron);

    // 4 Cardinal Recessed Arched Tunnel Portals (0°, 90°, 180°, 270°) with stepped stairs & twin slit windows
    for (let i = 0; i < 4; i++) {
      const portalGroup = new THREE.Group();
      portalGroup.rotation.y = (i * Math.PI) / 2;
      foundationGroup.add(portalGroup);

      // Stone portal housing projecting outward along +X
      const portalFrame = new THREE.Mesh(this.boxGeo, clayMat);
      portalFrame.scale.set(7.6, 11.4, 15.8);
      portalFrame.position.set(17.5, 5.7, 0);
      portalFrame.castShadow = castShadow;
      portalFrame.receiveShadow = true;
      portalGroup.add(portalFrame);

      // Sloped stone portal roof cap
      const portalCap = new THREE.Mesh(this.boxGeo, clayMat);
      portalCap.scale.set(6.2, 2.6, 14.2);
      portalCap.position.set(16.4, 12.1, 0);
      portalCap.rotation.z = 0.28;
      portalCap.castShadow = castShadow;
      portalGroup.add(portalCap);

      // Arched portal hood molding
      const archHood = new THREE.Mesh(this.harvesterArchGeo, clayMat);
      archHood.scale.set(4.6, 4.8, 3.4);
      archHood.rotation.y = Math.PI * 0.5;
      archHood.position.set(21.2, 5.6, 0);
      archHood.castShadow = castShadow;
      portalGroup.add(archHood);

      // Dark arched tunnel interior opening
      const cavityBox = new THREE.Mesh(this.boxGeo, darkMat);
      cavityBox.scale.set(2.4, 5.8, 7.6);
      cavityBox.position.set(20.6, 3.1, 0);
      portalGroup.add(cavityBox);

      const cavityArch = new THREE.Mesh(this.cylGeo, darkMat);
      cavityArch.scale.set(3.8, 2.4, 3.8);
      cavityArch.rotation.z = Math.PI * 0.5;
      cavityArch.position.set(20.6, 6.0, 0);
      portalGroup.add(cavityArch);

      // 4 miniature stepped masonry stairs descending out of the portal
      for (let s = 0; s < 4; s++) {
        const step = new THREE.Mesh(this.boxGeo, clayMat);
        step.scale.set(1.5, 0.72, 7.4 + s * 0.35);
        step.position.set(21.4 + s * 1.15, 2.2 - s * 0.62, 0);
        step.receiveShadow = true;
        portalGroup.add(step);
      }

      // Flanking twin recessed dark vertical slit windows ("00" silhouette on each side of the arch)
      for (const side of [-1, 1]) {
        for (let slit = 0; slit < 2; slit++) {
          const slitWin = new THREE.Mesh(this.boxGeo, darkMat);
          slitWin.scale.set(0.9, 2.7, 0.95);
          slitWin.position.set(21.35, 5.0, side * (5.25 + slit * 1.45));
          portalGroup.add(slitWin);
        }
        // Subtle low clay parapet cheek flanking stairs
        const cheek = new THREE.Mesh(this.boxGeo, clayMat);
        cheek.scale.set(4.8, 2.6, 1.3);
        cheek.position.set(23.1, 1.3, side * 4.5);
        cheek.receiveShadow = true;
        portalGroup.add(cheek);
      }
    }

    // -------------------------------------------------------------------------
    // 1B. STAGE 2 — 4 DIAGONAL ARMORED OBSIDIAN-CHITIN BUTTRESS FINS & SPIKES
    // -------------------------------------------------------------------------
    const buttressGroup = new THREE.Group();
    root.add(buttressGroup);

    for (let i = 0; i < 4; i++) {
      const finHolder = new THREE.Group();
      finHolder.rotation.y = Math.PI * 0.25 + (i * Math.PI) / 2;
      buttressGroup.add(finHolder);

      // Heavy angled dark forged-chitin armor fin
      const fin = new THREE.Mesh(this.boxGeo, armorMat);
      fin.scale.set(12.2, 13.4, 7.2);
      fin.position.set(17.8, 6.2, 0);
      fin.rotation.z = 0.42;
      fin.castShadow = castShadow;
      fin.receiveShadow = true;
      finHolder.add(fin);

      // Lower flared stone-chitin spur foot
      const foot = new THREE.Mesh(this.boxGeo, armorHiMat);
      foot.scale.set(7.4, 4.6, 8.0);
      foot.position.set(22.6, 2.1, 0);
      foot.rotation.z = 0.35;
      foot.castShadow = castShadow;
      finHolder.add(foot);

      // Upper dorsal buttress ridge spike (bold sharp upward chitin fang)
      const mainSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      mainSpike.scale.set(3.6, 12.2, 3.6);
      mainSpike.position.set(16.6, 16.0, 0);
      mainSpike.rotation.z = -0.22;
      mainSpike.castShadow = castShadow;
      finHolder.add(mainSpike);

      // Outer lower buttress spike
      const outerSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      outerSpike.scale.set(2.8, 8.6, 2.8);
      outerSpike.position.set(21.6, 10.6, 0);
      outerSpike.rotation.z = -0.34;
      outerSpike.castShadow = castShadow;
      finHolder.add(outerSpike);

      // Side armor cheek rivet studs
      for (const side of [-1, 1]) {
        const stud = new THREE.Mesh(this.sphereGeo, bronzeMat);
        stud.scale.setScalar(0.85);
        stud.position.set(19.6, 5.6, side * 3.8);
        finHolder.add(stud);
      }
    }

    // Armored collar transition ring between base and tower shaft
    const baseCollar = new THREE.Mesh(this.ringGeo, armorMat);
    baseCollar.scale.set(14.8, 14.8, 8.0);
    baseCollar.rotation.x = Math.PI * 0.5;
    baseCollar.position.y = 13.6;
    baseCollar.castShadow = castShadow;
    foundationGroup.add(baseCollar);

    // -------------------------------------------------------------------------
    // 2. STAGE 3 — CENTRAL TAPERED TOWER COLUMN (Y = 13.5 .. 33.8)
    // -------------------------------------------------------------------------
    const towerGroup = new THREE.Group();
    root.add(towerGroup);

    const towerCore = new THREE.Mesh(this.cylGeo, clayMat);
    towerCore.scale.set(12.2, 20.5, 12.2);
    towerCore.position.y = 23.6;
    towerCore.castShadow = castShadow;
    towerCore.receiveShadow = true;
    towerGroup.add(towerCore);

    // Inner dark armored backing behind vents
    const ventBacking = new THREE.Mesh(this.cylGeo, darkMat);
    ventBacking.scale.set(12.5, 18.6, 12.5);
    ventBacking.position.y = 23.4;
    towerGroup.add(ventBacking);

    // 5 Stacked Tiers of Glowing Golden-Amber Chevron Louver Vents on the 4 faces
    // (3 luminous front/flank faces + subtle rear side glow; back face has ribbed bio-conduit)
    const ventLevels = [16.2, 19.6, 23.0, 26.4, 29.8];
    for (let face = 0; face < 4; face++) {
      const faceGroup = new THREE.Group();
      faceGroup.rotation.y = (face * Math.PI) / 2;
      towerGroup.add(faceGroup);

      for (let li = 0; li < ventLevels.length; li++) {
        const ly = ventLevels[li];
        const taper = 1 - li * 0.048;
        const r = 11.4 * taper;

        // Twin angled chevron glowing golden-amber louver bars forming a bold V-vent on each face
        for (const side of [-1, 1]) {
          const glowBar = new THREE.Mesh(this.boxGeo, ventMat);
          glowBar.scale.set(1.9, 1.48, 4.9 * taper);
          glowBar.position.set(r + 0.55, ly, side * 2.25 * taper);
          glowBar.rotation.x = side * 0.26;
          faceGroup.add(glowBar);

          // Dark forged-chitin louver divider slat tucked cleanly above each glowing slit
          const slat = new THREE.Mesh(this.boxGeo, armorMat);
          slat.scale.set(1.45, 0.96, 4.7 * taper);
          slat.position.set(r + 0.25, ly + 1.45, side * 2.25 * taper);
          slat.rotation.x = side * 0.26;
          slat.castShadow = castShadow;
          faceGroup.add(slat);
        }
      }
    }

    // 4 Vertical Serrated Obsidian-Chitin Corner Spine Columns (45°, 135°, 225°, 315°)
    for (let c = 0; c < 4; c++) {
      const colGroup = new THREE.Group();
      colGroup.rotation.y = Math.PI * 0.25 + (c * Math.PI) / 2;
      towerGroup.add(colGroup);

      for (let seg = 0; seg < 6; seg++) {
        const sy = 15.2 + seg * 3.15;
        const taper = 1 - seg * 0.045;
        const plate = new THREE.Mesh(this.boxGeo, armorMat);
        plate.scale.set(4.6 * taper, 3.0, 5.2 * taper);
        plate.position.set(11.6 * taper, sy, 0);
        plate.rotation.z = 0.16;
        plate.castShadow = castShadow;
        colGroup.add(plate);

        // Outward-flaring serrated chitin spine barb on every plate
        const barb = new THREE.Mesh(this.spikeGeo, armorHiMat);
        barb.scale.set(1.5, 3.8 * taper, 1.5);
        barb.position.set(14.0 * taper, sy + 0.9, 0);
        barb.rotation.z = -0.92;
        colGroup.add(barb);
      }
    }

    // Heavy Rear Vertical Ribbed Bio-Conduit Column (Back View 180° at -X)
    const rearRiser = new THREE.Mesh(this.cylGeo, bronzeMat);
    rearRiser.scale.set(2.35, 19.5, 2.35);
    rearRiser.position.set(-11.4, 23.2, 0);
    rearRiser.castShadow = castShadow;
    towerGroup.add(rearRiser);
    for (let rib = 0; rib < 6; rib++) {
      const ring = new THREE.Mesh(this.ringGeo, armorMat);
      ring.scale.set(2.55, 2.55, 2.6);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(-11.4, 15.4 + rib * 3.05, 0);
      towerGroup.add(ring);
    }

    // Upper Swivel Neck Collar (dark forged obsidian-chitin with riveted metallic rim)
    const neckCollar = new THREE.Mesh(this.cylGeo, armorMat);
    neckCollar.scale.set(11.4, 3.2, 11.4);
    neckCollar.position.y = 33.4;
    neckCollar.castShadow = castShadow;
    towerGroup.add(neckCollar);

    const collarTrim = new THREE.Mesh(this.ringGeo, armorHiMat);
    collarTrim.scale.set(11.6, 11.6, 2.8);
    collarTrim.rotation.x = Math.PI * 0.5;
    collarTrim.position.y = 33.6;
    towerGroup.add(collarTrim);

    // -------------------------------------------------------------------------
    // 3. ROTATING BIO-MECHANICAL TURRET HEAD (mounted at Y = 36.6, aiming +X)
    // -------------------------------------------------------------------------
    const headPivot = new THREE.Group();
    headPivot.position.y = 36.6;
    root.add(headPivot);

    // Armored inner cranium core
    const cranium = new THREE.Mesh(this.sphereGeo, armorMat);
    cranium.scale.set(10.6, 7.8, 8.8);
    cranium.position.set(-0.5, 3.2, 0);
    cranium.castShadow = castShadow;
    headPivot.add(cranium);

    // Sweeping 5-Segment Armored Dorsal Carapace Hood (curving from brow +X over crown to tail -X)
    const hoodSegments: Array<{ x: number; y: number; sx: number; sy: number; sz: number; rz: number; hasSpike: boolean }> = [
      { x: 6.4, y: 7.4, sx: 6.0, sy: 3.3, sz: 6.2, rz: -0.34, hasSpike: true },
      { x: 1.8, y: 9.6, sx: 7.2, sy: 3.8, sz: 8.0, rz: -0.1, hasSpike: true },
      { x: -3.6, y: 10.2, sx: 7.0, sy: 3.7, sz: 8.4, rz: 0.22, hasSpike: true },
      { x: -8.6, y: 8.6, sx: 6.4, sy: 3.3, sz: 7.4, rz: 0.62, hasSpike: true },
      { x: -12.2, y: 5.2, sx: 5.2, sy: 2.7, sz: 5.8, rz: 1.08, hasSpike: true },
    ];
    for (let si = 0; si < hoodSegments.length; si++) {
      const seg = hoodSegments[si];
      const plate = new THREE.Mesh(this.sphereGeo, si % 2 === 0 ? armorMat : armorHiMat);
      plate.scale.set(seg.sx, seg.sy, seg.sz);
      plate.position.set(seg.x, seg.y, 0);
      plate.rotation.z = seg.rz;
      plate.castShadow = castShadow;
      headPivot.add(plate);

      // Bold sharp dorsal spine spikes marching down the carapace crest
      if (seg.hasSpike) {
        const dorsalSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
        dorsalSpike.scale.set(1.9, 6.8 - si * 0.55, 1.9);
        dorsalSpike.position.set(seg.x - 0.6, seg.y + seg.sy + 1.5, 0);
        dorsalSpike.rotation.z = seg.rz + 0.52;
        dorsalSpike.castShadow = castShadow;
        headPivot.add(dorsalSpike);

        // Paired lateral brow/hood spines on forward plates
        if (si < 3) {
          for (const side of [-1, 1]) {
            const sideHorn = new THREE.Mesh(this.spikeGeo, armorHiMat);
            sideHorn.scale.set(1.55, 5.4, 1.55);
            sideHorn.position.set(seg.x + 0.4, seg.y + 2.1, side * (seg.sz * 0.65));
            sideHorn.rotation.z = seg.rz + 0.3;
            sideHorn.rotation.x = side * 0.55;
            headPivot.add(sideHorn);
          }
        }
      }
    }

    // Subtle team crest emblem tucked atop front brow plate
    const browTeamGem = new THREE.Mesh(this.crystalGeo, teamMat);
    browTeamGem.scale.set(2.0, 1.1, 1.5);
    browTeamGem.position.set(8.6, 8.6, 0);
    headPivot.add(browTeamGem);

    // Twin Crescent Forged-Chitin Spiked Side Cheek Shields (Left -Z & Right +Z)
    for (const side of [-1, 1]) {
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(0.5, 3.6, side * 11.0);
      shieldGroup.rotation.x = side * 0.24;
      shieldGroup.rotation.y = side * -0.22;
      headPivot.add(shieldGroup);

      // Main sculpted armored cheek plate (flared crescent vertical shield)
      const mainPlate = new THREE.Mesh(this.sphereGeo, armorMat);
      mainPlate.scale.set(8.2, 9.0, 2.4);
      mainPlate.castShadow = castShadow;
      shieldGroup.add(mainPlate);

      // Raised metallic ridge trim
      const ridge = new THREE.Mesh(this.sphereGeo, armorHiMat);
      ridge.scale.set(5.8, 6.6, 1.7);
      ridge.position.set(0.8, 0.4, side * 1.15);
      shieldGroup.add(ridge);

      // 4 bold perimeter spikes flaring off each cheek shield rim (iconic silhouette!)
      const rimAngles = [-0.85, -0.22, 0.42, 1.05];
      for (let ri = 0; ri < rimAngles.length; ri++) {
        const ra = rimAngles[ri];
        const rimSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
        rimSpike.scale.set(1.85, 6.2, 1.85);
        rimSpike.position.set(Math.cos(ra) * 6.8 - 1.0, Math.sin(ra) * 8.0, side * 1.8);
        rimSpike.rotation.z = ra - Math.PI * 0.5;
        rimSpike.rotation.x = side * 0.62;
        rimSpike.castShadow = castShadow;
        shieldGroup.add(rimSpike);
      }

      // 3 metallic cheek rivets
      for (let rv = 0; rv < 3; rv++) {
        const rivet = new THREE.Mesh(this.sphereGeo, bronzeMat);
        rivet.scale.setScalar(0.85);
        rivet.position.set(-2.0 + rv * 2.3, -2.5 + rv * 2.4, side * 2.35);
        shieldGroup.add(rivet);
      }
    }

    // Twin Plump Glowing Rear Golden-Amber Bio-Sacs (Venom Reservoirs tucked beneath rear hood)
    const leftSacGroup = new THREE.Group();
    leftSacGroup.position.set(-9.4, 2.6, -5.6);
    headPivot.add(leftSacGroup);

    const rightSacGroup = new THREE.Group();
    rightSacGroup.position.set(-9.4, 2.6, 5.6);
    headPivot.add(rightSacGroup);

    for (const [side, sacGrp] of [
      [-1, leftSacGroup],
      [1, rightSacGroup],
    ] as const) {
      // Primary plump glowing amber reservoir lobe
      const mainBulb = new THREE.Mesh(this.sphereGeo, sacMat);
      mainBulb.scale.set(5.4, 4.4, 4.4);
      mainBulb.rotation.y = side * 0.25;
      sacGrp.add(mainBulb);

      // Secondary upper translucent blister bulge
      const subBulb = new THREE.Mesh(this.sphereGeo, sacMat);
      subBulb.scale.set(3.6, 3.0, 3.2);
      subBulb.position.set(1.8, 1.5, side * 1.2);
      sacGrp.add(subBulb);

      // Dark forged-chitin retaining collar strap hugging the amber sac
      const strap = new THREE.Mesh(this.ringGeo, armorMat);
      strap.scale.set(4.5, 4.5, 4.8);
      strap.rotation.y = Math.PI * 0.5 + side * 0.25;
      strap.position.set(1.6, 0.2, side * -0.4);
      sacGrp.add(strap);
    }

    // Curved Ribbed Rear Umbilical Bio-Conduit Pipe looping from beneath amber sacs into neck collar
    const rearPipe = new THREE.Mesh(this.turretRearPipeGeo, bronzeMat);
    rearPipe.castShadow = castShadow;
    headPivot.add(rearPipe);

    for (let pr = 0; pr < 5; pr++) {
      const frac = 0.14 + pr * 0.18;
      const pt = this.turretRearPipeGeo.parameters.path.getPoint(frac);
      const tang = this.turretRearPipeGeo.parameters.path.getTangent(frac);
      const rib = new THREE.Mesh(this.ringGeo, armorMat);
      rib.scale.set(1.65, 1.65, 2.2);
      rib.position.copy(pt);
      rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tang);
      headPivot.add(rib);
    }

    // -------------------------------------------------------------------------
    // 4. ARTICULATED ORGANIC BIO-CANNON BARREL (recoils along -X on attack!)
    // -------------------------------------------------------------------------
    const barrelPivot = new THREE.Group();
    barrelPivot.position.set(6.4, 2.8, 0);
    headPivot.add(barrelPivot);

    // Armored collar cuff where barrel exits cranium
    const barrelCuff = new THREE.Mesh(this.cylGeo, armorHiMat);
    barrelCuff.scale.set(5.4, 4.2, 5.4);
    barrelCuff.rotation.z = -Math.PI * 0.5;
    barrelCuff.position.set(1.4, 0, 0);
    barrelCuff.castShadow = castShadow;
    barrelPivot.add(barrelCuff);

    // Main warm earthy-chitin organic bio-cannon tube (extends +X from 2 to 16.5)
    const barrelTube = new THREE.Mesh(this.cylGeo, this.turretBarrelMat);
    barrelTube.scale.set(4.1, 15.2, 4.1);
    barrelTube.rotation.z = -Math.PI * 0.5;
    barrelTube.position.set(9.2, 0, 0);
    barrelTube.castShadow = castShadow;
    barrelPivot.add(barrelTube);

    // 4 Organic Ribbed Constriction Rings along the cannon barrel
    for (let br = 0; br < 4; br++) {
      const ring = new THREE.Mesh(this.ringGeo, this.turretBarrelMat);
      const rScale = 4.25 - br * 0.14;
      ring.scale.set(rScale, rScale, 4.2);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(4.5 + br * 3.4, 0, 0);
      barrelPivot.add(ring);
    }

    // Glowing Golden-Amber Side Venom Pores flanking the barrel (+Z and -Z)
    for (const side of [-1, 1]) {
      const poreSlot = new THREE.Mesh(this.boxGeo, darkMat);
      poreSlot.scale.set(8.8, 2.1, 1.2);
      poreSlot.position.set(9.4, 0.2, side * 3.6);
      barrelPivot.add(poreSlot);

      for (let pi = 0; pi < 3; pi++) {
        const pore = new THREE.Mesh(this.sphereGeo, ventMat);
        pore.scale.set(1.15, 0.78, 0.85);
        pore.position.set(6.4 + pi * 2.9, 0.2, side * 4.05);
        barrelPivot.add(pore);
      }
    }

    // Recessed Pitch-Black Hollow Cannon Bore Mouth at muzzle tip
    const muzzleLip = new THREE.Mesh(this.ringGeo, this.turretBarrelMat);
    muzzleLip.scale.set(3.85, 3.85, 5.2);
    muzzleLip.rotation.y = Math.PI * 0.5;
    muzzleLip.position.set(16.4, 0, 0);
    barrelPivot.add(muzzleLip);

    const boreCavity = new THREE.Mesh(this.cylGeo, darkMat);
    boreCavity.scale.set(3.2, 2.2, 3.2);
    boreCavity.rotation.z = -Math.PI * 0.5;
    boreCavity.position.set(16.2, 0, 0);
    barrelPivot.add(boreCavity);

    // 4 Articulated Curved Muzzle Pincer Mandibles (Upper, Lower, Left, Right)
    // Upper Jaw (pivots around Z: positive opens upward!)
    const upperJawPivot = new THREE.Group();
    upperJawPivot.position.set(15.6, 2.8, 0);
    barrelPivot.add(upperJawPivot);
    const upperFang = new THREE.Mesh(this.turretJawGeo, jawMat);
    upperFang.scale.set(1.18, 1.12, 1.15);
    upperFang.castShadow = castShadow;
    upperJawPivot.add(upperFang);

    // Lower Jaw (mirrored in Y: negative Z opens downward!)
    const lowerJawPivot = new THREE.Group();
    lowerJawPivot.position.set(15.6, -2.8, 0);
    barrelPivot.add(lowerJawPivot);
    const lowerFang = new THREE.Mesh(this.turretJawGeo, jawMat);
    lowerFang.scale.set(1.18, -1.12, 1.15);
    lowerFang.castShadow = castShadow;
    lowerJawPivot.add(lowerFang);

    // Left Lateral Pincer (-Z, hooks inward toward +Z)
    const leftJawPivot = new THREE.Group();
    leftJawPivot.position.set(15.4, 0, -2.9);
    barrelPivot.add(leftJawPivot);
    const leftFang = new THREE.Mesh(this.turretJawGeo, jawMat);
    leftFang.rotation.x = -Math.PI * 0.5;
    leftFang.scale.set(0.95, 0.92, 0.95);
    leftJawPivot.add(leftFang);

    // Right Lateral Pincer (+Z, hooks inward toward -Z)
    const rightJawPivot = new THREE.Group();
    rightJawPivot.position.set(15.4, 0, 2.9);
    barrelPivot.add(rightJawPivot);
    const rightFang = new THREE.Mesh(this.turretJawGeo, jawMat);
    rightFang.rotation.x = Math.PI * 0.5;
    rightFang.scale.set(0.95, 0.92, 0.95);
    rightJawPivot.add(rightFang);

    // Twin Lower Tactile Barb Feelers beneath barrel throat
    const leftFeelerPivot = new THREE.Group();
    leftFeelerPivot.position.set(4.2, -3.1, -2.2);
    barrelPivot.add(leftFeelerPivot);
    const leftFeeler = new THREE.Mesh(this.turretFeelerGeo, jawMat);
    leftFeeler.scale.set(1, 1, -1);
    leftFeelerPivot.add(leftFeeler);

    const rightFeelerPivot = new THREE.Group();
    rightFeelerPivot.position.set(4.2, -3.1, 2.2);
    barrelPivot.add(rightFeelerPivot);
    const rightFeeler = new THREE.Mesh(this.turretFeelerGeo, jawMat);
    rightFeelerPivot.add(rightFeeler);

    // Golden-Amber Muzzle Flash Burst VFX Group at barrel tip
    const muzzleFlashGroup = new THREE.Group();
    muzzleFlashGroup.position.set(19.2, 0, 0);
    muzzleFlashGroup.visible = false;
    barrelPivot.add(muzzleFlashGroup);

    const flashCore = new THREE.Mesh(this.sphereGeo, muzzleFlashMat);
    flashCore.scale.set(4.8, 3.6, 3.6);
    muzzleFlashGroup.add(flashCore);

    for (let fi = 0; fi < 4; fi++) {
      const flareRay = new THREE.Mesh(this.spikeGeo, muzzleFlashMat);
      flareRay.scale.set(2.4, 11.0, 2.4);
      flareRay.rotation.z = -Math.PI * 0.5 + (fi % 2 === 0 ? 0.25 : -0.25);
      flareRay.rotation.x = (fi / 4) * Math.PI * 2;
      flareRay.position.set(4.2, 0, 0);
      muzzleFlashGroup.add(flareRay);
    }

    // Rising bio-weaving construction scanner ring & glowing ground foundation sigil
    const constructRing = new THREE.Mesh(this.ringGeo, constructRingMat);
    constructRing.rotation.x = Math.PI * 0.5;
    constructRing.scale.set(24, 24, 3.6);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(28.5, 28.5, 1);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    // -------------------------------------------------------------------------
    // 6. UPGRADING CALIBRATION FORGE RINGS (clearly visible when researching)
    // -------------------------------------------------------------------------
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    // Unscaled pivot group for upgradeRingA so child calibration crystals keep true scale & orbit radius
    const upgradeRingA = new THREE.Group();
    upgradeRingA.rotation.x = Math.PI * 0.5;
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(18.0, 18.0, 5.6);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingB.rotation.x = Math.PI * 0.5;
    upgradeRingB.scale.set(23.5, 23.5, 4.2);
    upgradeRingB.position.y = 14.5;
    upgradeGroup.add(upgradeRingB);

    // 4 floating forged-gold diamond calibration nodes + vertical forge pillars clearly visible from RTS zoom
    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const node = new THREE.Mesh(this.crystalGeo, this.queenGoldMat);
      node.scale.set(2.0, 3.4, 2.0);
      node.rotation.x = -Math.PI * 0.5;
      node.position.set(Math.cos(ua) * 18.8, Math.sin(ua) * 18.8, 0);
      upgradeRingA.add(node);

      const pillar = new THREE.Mesh(this.cylGeo, upgradeRingMat);
      pillar.scale.set(0.85, 34, 0.85);
      pillar.position.set(Math.cos(ua) * 19.8, 18.0, Math.sin(ua) * 19.8);
      upgradeGroup.add(pillar);
    }

    // -------------------------------------------------------------------------
    // 7. ACTIVE SUPPORT BASTION FORTIFICATION EXTRA ANIMATION & SHIELD DEFLECT
    // -------------------------------------------------------------------------
    const supportAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const supportVeinsMat = this.turretVentBaseMat.clone();
    const supportShieldMat = new THREE.MeshBasicMaterial({
      color: 0xffe074,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Fortified golden bio-resin veins climbing the turret tower & cheek collar when linked
    const supportVeinsGroup = new THREE.Group();
    supportVeinsGroup.visible = false;
    towerGroup.add(supportVeinsGroup);

    const waistVeinBand = new THREE.Mesh(this.ringGeo, supportVeinsMat);
    waistVeinBand.rotation.x = Math.PI * 0.5;
    waistVeinBand.scale.set(12.2, 12.2, 3.2);
    waistVeinBand.position.y = 16.5;
    supportVeinsGroup.add(waistVeinBand);

    const upperVeinBand = new THREE.Mesh(this.ringGeo, supportVeinsMat);
    upperVeinBand.rotation.x = Math.PI * 0.5;
    upperVeinBand.scale.set(9.6, 9.6, 2.8);
    upperVeinBand.position.y = 31.2;
    supportVeinsGroup.add(upperVeinBand);

    for (let vi = 0; vi < 4; vi++) {
      const va = (vi * Math.PI) / 2 + Math.PI / 4;
      const conduitRib = new THREE.Mesh(this.cylGeo, supportVeinsMat);
      conduitRib.scale.set(0.95, 16.5, 0.95);
      conduitRib.position.set(Math.cos(va) * 11.4, 24.0, Math.sin(va) * 11.4);
      conduitRib.rotation.z = Math.cos(va) * 0.14;
      conduitRib.rotation.x = -Math.sin(va) * 0.14;
      supportVeinsGroup.add(conduitRib);
    }

    // Orbiting protective golden fortification halo (active only when Support Bastion has fuel!)
    const supportHaloGroup = new THREE.Group();
    supportHaloGroup.position.y = 26.5;
    supportHaloGroup.visible = false;
    root.add(supportHaloGroup);

    const supportHaloRing = new THREE.Mesh(this.ringGeo, supportAuraMat);
    supportHaloRing.rotation.x = Math.PI * 0.5;
    supportHaloRing.scale.set(17.8, 17.8, 2.2);
    supportHaloGroup.add(supportHaloRing);

    for (let si = 0; si < 3; si++) {
      const sa = (si / 3) * Math.PI * 2;
      const shieldRune = new THREE.Mesh(this.boxGeo, supportAuraMat);
      shieldRune.scale.set(1.2, 5.2, 4.4);
      shieldRune.position.set(Math.cos(sa) * 18.2, 2.2, Math.sin(sa) * 18.2);
      shieldRune.rotation.y = -sa;
      supportHaloGroup.add(shieldRune);
    }

    // Protective golden deflection dome flashing brightly when Support Bastion absorbs a hit
    const supportShieldMesh = new THREE.Mesh(this.sphereGeo, supportShieldMat);
    supportShieldMesh.scale.set(27, 30, 27);
    supportShieldMesh.position.y = 23.0;
    supportShieldMesh.visible = false;
    root.add(supportShieldMesh);

    return {
      defensiveTurret: {
        foundationGroup,
        buttressGroup,
        towerGroup,
        headPivot,
        barrelPivot,
        upperJawPivot,
        lowerJawPivot,
        leftJawPivot,
        rightJawPivot,
        leftFeelerPivot,
        rightFeelerPivot,
        leftSacGroup,
        rightSacGroup,
        muzzleFlashGroup,
        sacMat,
        ventMat,
        muzzleFlashMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        supportHaloGroup,
        supportAuraMat,
        supportVeinsGroup,
        supportVeinsMat,
        supportShieldMesh,
        supportShieldMat,
      },
      pulseCore: leftSacGroup,
    };
  }

  /**
   * Builds the 3D Support Bastion ("Bâtiment de Soutien avec Liens de Connexion")
   * faithful to the 8-view reference turnaround sheet:
   *  - Octagonal carved clay-stone base & 8 corner pillars framing 8 glowing golden-amber
   *    vertical-bar clerestory grille bays
   *  - 8 radial heavy dark forged-chitin spiked junction nozzles (0°..315° every 45°) with
   *    viscous golden-amber resin oozing onto ground puddles & flanked by 16 curved ribbed
   *    amber feeder tubes
   *  - Segmented dark obsidian-slate riveted carapace dome with 2 concentric rings of bold
   *    curved chitin spikes (8 outer + 8 inner)
   *  - 4 curved obsidian-bronze apex claws cradling a glowing faceted golden-amber ovoid crystal
   *  - Dedicated damage-absorption protective shockwave dome/ring + orbiting upgrade forge rings
   */
  private buildSupportBastionHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    supportBastion: SupportBastionRigParts;
    pulseCore: THREE.Object3D;
  } {
    // Per-rig cloned glowing materials so each Support Bastion independently shifts
    // between active golden glow, dull/terne dry state, absorb flare, and upgrade surge
    const crystalMat = this.supportCrystalBaseMat.clone();
    const grilleMat = this.supportGrilleBaseMat.clone();
    const resinMat = this.supportResinBaseMat.clone();

    const absorbMat = new THREE.MeshBasicMaterial({
      color: 0xffd54f,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc845,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const goldMat = this.queenGoldMat;

    // -------------------------------------------------------------------------
    // STAGE 1: OCTAGONAL CARVED CLAY-STONE PLINTH & 8-BAY GOLDEN CLERESTORY DRUM
    // -------------------------------------------------------------------------
    const baseDrumGroup = new THREE.Group();
    root.add(baseDrumGroup);

    const lowerPlinth = new THREE.Mesh(this.cylGeo, clayMat);
    lowerPlinth.scale.set(20.5, 11.2, 20.5);
    lowerPlinth.position.y = 5.6;
    lowerPlinth.rotation.y = Math.PI / 8;
    lowerPlinth.castShadow = castShadow;
    lowerPlinth.receiveShadow = true;
    baseDrumGroup.add(lowerPlinth);

    // Glowing golden-amber inner clerestory drum visible behind vertical grille bars
    const grilleCore = new THREE.Mesh(this.cylGeo, grilleMat);
    grilleCore.scale.set(16.2, 7.6, 16.2);
    grilleCore.position.y = 14.4;
    baseDrumGroup.add(grilleCore);

    // Upper clay cornice ring capping the clerestory drum
    const cornice = new THREE.Mesh(this.ringGeo, clayMat);
    cornice.rotation.x = Math.PI * 0.5;
    cornice.scale.set(17.2, 17.2, 5.2);
    cornice.position.y = 18.0;
    baseDrumGroup.add(cornice);

    // 8 Carved vertical clay-stone structural pilasters (offset 22.5° between the 8 nozzles)
    for (let i = 0; i < 8; i++) {
      const pa = (i * Math.PI) / 4 + Math.PI / 8;
      const pillar = new THREE.Mesh(this.boxGeo, clayMat);
      pillar.scale.set(2.9, 17.6, 3.2);
      pillar.position.set(Math.cos(pa) * 16.8, 9.2, Math.sin(pa) * 16.8);
      pillar.rotation.y = -pa;
      pillar.castShadow = castShadow;
      pillar.receiveShadow = true;
      baseDrumGroup.add(pillar);

      // Bronze decorative rivet plate on pillar shoulder
      const cap = new THREE.Mesh(this.boxGeo, bronzeMat);
      cap.scale.set(3.2, 1.5, 3.5);
      cap.position.set(Math.cos(pa) * 17.0, 17.6, Math.sin(pa) * 17.0);
      cap.rotation.y = -pa;
      baseDrumGroup.add(cap);
    }

    // Vertical dark grille mullion bars across all 8 glowing clerestory bays
    for (let i = 0; i < 8; i++) {
      const bayAngle = (i * Math.PI) / 4;
      for (const barOff of [-0.14, -0.047, 0.047, 0.14]) {
        const a = bayAngle + barOff;
        const bar = new THREE.Mesh(this.boxGeo, bronzeMat);
        bar.scale.set(0.65, 6.8, 0.65);
        bar.position.set(Math.cos(a) * 16.5, 14.3, Math.sin(a) * 16.5);
        bar.rotation.y = -a;
        baseDrumGroup.add(bar);
      }
    }

    // -------------------------------------------------------------------------
    // STAGE 2: 8 RADIAL ARMORED BIO-CONDUIT NOZZLES + OOZING RESIN + FEEDER TUBES
    // -------------------------------------------------------------------------
    const nozzlesGroup = new THREE.Group();
    root.add(nozzlesGroup);

    for (let i = 0; i < 8; i++) {
      const na = (i * Math.PI) / 4;
      const nozzleUnit = new THREE.Group();
      nozzleUnit.rotation.y = na;
      nozzlesGroup.add(nozzleUnit);

      // Heavy armored dark-chitin circular nozzle sleeve extending along +X
      const sleeve = new THREE.Mesh(this.cylGeo, armorMat);
      sleeve.scale.set(5.4, 11.4, 5.4);
      sleeve.rotation.z = Math.PI * 0.5;
      sleeve.position.set(17.6, 5.4, 0);
      sleeve.castShadow = castShadow;
      sleeve.receiveShadow = true;
      nozzleUnit.add(sleeve);

      // Overlapping riveted dorsal armor collar band around nozzle
      const midBand = new THREE.Mesh(this.ringGeo, armorHiMat);
      midBand.rotation.y = Math.PI * 0.5;
      midBand.scale.set(5.2, 5.2, 4.4);
      midBand.position.set(17.8, 5.4, 0);
      nozzleUnit.add(midBand);

      // Bronze reinforced outer nozzle mouth flange
      const mouthFlange = new THREE.Mesh(this.ringGeo, bronzeMat);
      mouthFlange.rotation.y = Math.PI * 0.5;
      mouthFlange.scale.set(5.1, 5.1, 3.8);
      mouthFlange.position.set(23.1, 5.4, 0);
      nozzleUnit.add(mouthFlange);

      // Dark hollow nozzle throat interior
      const throat = new THREE.Mesh(this.cylGeo, darkMat);
      throat.scale.set(4.1, 2.2, 4.1);
      throat.rotation.z = Math.PI * 0.5;
      throat.position.set(22.5, 5.4, 0);
      nozzleUnit.add(throat);

      // 3 Sharp dorsal spikes along nozzle ridge
      for (const sx of [15.5, 19.2, 22.3]) {
        const sp = new THREE.Mesh(this.spikeGeo, armorHiMat);
        sp.scale.set(1.65, 3.8, 1.65);
        sp.position.set(sx, 10.6, 0);
        sp.rotation.z = -0.22;
        nozzleUnit.add(sp);
      }

      // Viscous golden-amber resin pouring out of the nozzle bottom lip onto a floor puddle
      const mouthLipResin = new THREE.Mesh(this.sphereGeo, resinMat);
      mouthLipResin.scale.set(2.4, 1.9, 3.3);
      mouthLipResin.position.set(23.2, 2.4, 0);
      nozzleUnit.add(mouthLipResin);

      const resinPour = new THREE.Mesh(this.cylGeo, resinMat);
      resinPour.scale.set(2.1, 2.6, 2.8);
      resinPour.position.set(24.0, 1.3, 0);
      resinPour.rotation.z = -0.28;
      nozzleUnit.add(resinPour);

      const resinPuddle = new THREE.Mesh(this.cylGeo, resinMat);
      resinPuddle.scale.set(4.3, 0.55, 4.6);
      resinPuddle.position.set(25.2, 0.28, 0);
      nozzleUnit.add(resinPuddle);

      // Twin curved ribbed golden-amber feeder tubes flanking each nozzle
      for (const side of [-1, 1]) {
        const tube = new THREE.Mesh(this.supportFeederTubeGeo, bronzeMat);
        tube.position.z = side * 4.55;
        tube.scale.z = side;
        nozzleUnit.add(tube);

        const tubeHighlight = new THREE.Mesh(this.sphereGeo, resinMat);
        tubeHighlight.scale.set(1.4, 1.4, 1.4);
        tubeHighlight.position.set(18.6, 9.2, side * 5.0);
        nozzleUnit.add(tubeHighlight);
      }
    }

    // -------------------------------------------------------------------------
    // STAGE 3: SEGMENTED RIVETED DARK CARAPACE DOME + TWIN SPIKE RINGS
    // -------------------------------------------------------------------------
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 17.6;
    root.add(domeGroup);

    // Main sculpted carapace dome shell
    const domeShell = new THREE.Mesh(this.harvesterDomeGeo, armorMat);
    domeShell.scale.set(18.5, 13.8, 18.5);
    domeShell.castShadow = castShadow;
    domeShell.receiveShadow = true;
    domeGroup.add(domeShell);

    // Lower scalloped armored brow rim overlapping clerestory bays
    const domeBrow = new THREE.Mesh(this.ringGeo, armorHiMat);
    domeBrow.rotation.x = Math.PI * 0.5;
    domeBrow.scale.set(17.9, 17.9, 4.4);
    domeBrow.position.y = 0.6;
    domeGroup.add(domeBrow);

    // 8 Meridian riveted armor seam ribs + 8 outer long horn spikes + 8 inner upper spikes
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const midA = a + Math.PI / 8;

      // Meridian armor rib plate
      const seam = new THREE.Mesh(this.boxGeo, armorHiMat);
      seam.scale.set(1.5, 12.2, 2.2);
      seam.position.set(Math.cos(midA) * 13.6, 5.4, Math.sin(midA) * 13.6);
      seam.rotation.y = -midA;
      seam.rotation.z = 0.62;
      domeGroup.add(seam);

      // Outer ring of 8 bold curved horn spikes (above each nozzle / clerestory bay)
      const outerSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      outerSpike.scale.set(3.2, 9.6, 3.2);
      outerSpike.position.set(Math.cos(a) * 15.2, 4.8, Math.sin(a) * 15.2);
      outerSpike.rotation.y = -a;
      outerSpike.rotation.z = -0.52;
      outerSpike.castShadow = castShadow;
      domeGroup.add(outerSpike);

      // Inner upper ring of 8 sharp spikes framing the summit crown
      const innerSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      innerSpike.scale.set(2.4, 7.2, 2.4);
      innerSpike.position.set(Math.cos(midA) * 9.8, 10.6, Math.sin(midA) * 9.8);
      innerSpike.rotation.y = -midA;
      innerSpike.rotation.z = -0.28;
      innerSpike.castShadow = castShadow;
      domeGroup.add(innerSpike);

      // Rivet stud along brow
      const rivet = new THREE.Mesh(this.sphereGeo, goldMat);
      rivet.scale.setScalar(0.85);
      rivet.position.set(Math.cos(a) * 17.6, 1.4, Math.sin(a) * 17.6);
      domeGroup.add(rivet);
    }

    // -------------------------------------------------------------------------
    // STAGE 4: 4 CURVED APEX OBSIDIAN-BRONZE CLAWS CRADLING THE SUMMIT CRYSTAL
    // -------------------------------------------------------------------------
    const clawsGroup = new THREE.Group();
    clawsGroup.position.y = 28.8;
    root.add(clawsGroup);

    const summitCollar = new THREE.Mesh(this.ringGeo, bronzeMat);
    summitCollar.rotation.x = Math.PI * 0.5;
    summitCollar.scale.set(6.8, 6.8, 3.6);
    summitCollar.position.y = 0.6;
    clawsGroup.add(summitCollar);

    for (let i = 0; i < 4; i++) {
      const ca = (i * Math.PI) / 2 + Math.PI / 4;
      const clawHolder = new THREE.Group();
      clawHolder.rotation.y = ca;
      clawsGroup.add(clawHolder);

      const clawCurve = new THREE.Mesh(this.supportClawGeo, armorHiMat);
      clawCurve.castShadow = castShadow;
      clawHolder.add(clawCurve);

      const clawTip = new THREE.Mesh(this.spikeGeo, bronzeMat);
      clawTip.scale.set(1.5, 4.4, 1.5);
      clawTip.position.set(3.5, 13.8, 0);
      clawTip.rotation.z = 0.42;
      clawHolder.add(clawTip);
    }

    // -------------------------------------------------------------------------
    // STAGE 5: FACETED GOLDEN-AMBER OVOID APEX CRYSTAL
    // -------------------------------------------------------------------------
    const crystalPivot = new THREE.Group();
    crystalPivot.position.y = 35.6;
    root.add(crystalPivot);

    const crystalMesh = new THREE.Mesh(this.supportCrystalGeo, crystalMat);
    crystalMesh.scale.set(5.4, 7.6, 5.4);
    crystalMesh.castShadow = castShadow;
    crystalPivot.add(crystalMesh);

    // -------------------------------------------------------------------------
    // VFX: DAMAGE-ABSORB ("SOUTIEN") PROTECTIVE SHOCKWAVE + UPGRADE FORGE RINGS
    // -------------------------------------------------------------------------
    const absorbDomeMesh = new THREE.Mesh(this.sphereGeo, absorbMat);
    absorbDomeMesh.scale.set(27, 25, 27);
    absorbDomeMesh.position.y = 19.0;
    absorbDomeMesh.visible = false;
    root.add(absorbDomeMesh);

    // Vertical golden apex beacon inside absorbDomeMesh (in unit dome space) so damage-absorb pops from RTS zoom
    const absorbBeacon = new THREE.Mesh(this.cylGeo, absorbMat);
    absorbBeacon.scale.set(0.18, 2.1, 0.18);
    absorbBeacon.position.y = 0.65;
    absorbDomeMesh.add(absorbBeacon);

    const absorbRingMesh = new THREE.Mesh(this.ringGeo, absorbMat);
    absorbRingMesh.rotation.x = Math.PI * 0.5;
    absorbRingMesh.scale.set(28, 28, 5.4);
    absorbRingMesh.position.y = 16.0;
    absorbRingMesh.visible = false;
    root.add(absorbRingMesh);

    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    // Unscaled pivot group for upgradeRingA so child calibration gems keep true scale & orbit radius
    const upgradeRingA = new THREE.Group();
    upgradeRingA.rotation.x = Math.PI * 0.5;
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(23.0, 23.0, 5.6);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingB.rotation.x = Math.PI * 0.5;
    upgradeRingB.scale.set(16.8, 16.8, 4.2);
    upgradeRingB.position.y = 26.0;
    upgradeGroup.add(upgradeRingB);

    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(this.crystalGeo, goldMat);
      gem.scale.set(2.0, 3.4, 2.0);
      gem.rotation.x = -Math.PI * 0.5;
      gem.position.set(Math.cos(ua) * 23.4, Math.sin(ua) * 23.4, 0);
      upgradeRingA.add(gem);

      const pillar = new THREE.Mesh(this.cylGeo, upgradeRingMat);
      pillar.scale.set(0.92, 32, 0.92);
      pillar.position.set(Math.cos(ua) * 23.6, 17.5, Math.sin(ua) * 23.6);
      upgradeGroup.add(pillar);
    }

    // 5-stage bio-weaving construction rings
    const constructRing = new THREE.Mesh(this.ringGeo, constructRingMat);
    constructRing.rotation.x = Math.PI * 0.5;
    constructRing.scale.set(25.5, 25.5, 3.8);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(29.0, 29.0, 1);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      supportBastion: {
        baseDrumGroup,
        nozzlesGroup,
        domeGroup,
        clawsGroup,
        crystalPivot,
        crystalMat,
        grilleMat,
        resinMat,
        absorbDomeMesh,
        absorbRingMesh,
        absorbMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: crystalPivot,
    };
  }

  /**
   * Builds the Integrated Connected-Building Design Variant ("Variante Connectée"):
   * A sculpted dark forged-chitin & bronze Bio-Link Receptor Collar with riveted clamps,
   * crest spikes, and creeping golden-amber resin intake veins that blend seamlessly into
   * the connected building's skin (hidden when unlinked, rotated toward the Support Bastion
   * when linked, and shifting resin glow to dull/terne when the Support Bastion is dry!).
   */
  private buildBuildingSupportDock(
    root: THREE.Group,
    type: BuildingType,
    dockRadius: number,
    castShadow: boolean
  ): SupportDockRigParts {
    const resinMat = this.supportResinBaseMat.clone();
    const trimMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;

    const pivot = new THREE.Group();
    pivot.visible = false;
    root.add(pivot);

    // Sculpted armored receptor mantle mounted flush on the target building's perimeter (+X)
    const housing = new THREE.Mesh(this.cylGeo, armorMat);
    housing.scale.set(6.0, 7.6, 6.0);
    housing.rotation.z = Math.PI * 0.5;
    housing.position.set(dockRadius - 1.5, 5.5, 0);
    housing.castShadow = castShadow;
    housing.receiveShadow = true;
    pivot.add(housing);

    // Riveted bronze receptor flange lip that receives the incoming Viscous Bio-Link
    const collar = new THREE.Mesh(this.ringGeo, bronzeMat);
    collar.rotation.y = Math.PI * 0.5;
    collar.scale.set(5.8, 5.8, 4.2);
    collar.position.set(dockRadius + 2.1, 5.5, 0);
    pivot.add(collar);

    const cavity = new THREE.Mesh(this.cylGeo, darkMat);
    cavity.scale.set(4.5, 1.8, 4.5);
    cavity.rotation.z = Math.PI * 0.5;
    cavity.position.set(dockRadius + 1.6, 5.5, 0);
    pivot.add(cavity);

    // Overlapping dorsal armor hood + 3 sharp integration spikes
    const hood = new THREE.Mesh(this.boxGeo, armorHiMat);
    hood.scale.set(6.8, 4.6, 11.4);
    hood.position.set(dockRadius - 2.4, 9.8, 0);
    hood.rotation.z = 0.24;
    hood.castShadow = castShadow;
    pivot.add(hood);

    for (const sz of [-3.6, 0, 3.6]) {
      const sp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      sp.scale.set(1.75, 4.6, 1.75);
      sp.position.set(dockRadius - 1.2, 12.2, sz);
      sp.rotation.z = -0.35;
      sp.rotation.x = sz * 0.08;
      pivot.add(sp);
    }

    // Twin angled riveted flank clamp feet grounding the socket seamlessly to the building plinth
    for (const side of [-1, 1]) {
      const clampFoot = new THREE.Mesh(this.boxGeo, armorHiMat);
      clampFoot.scale.set(5.2, 4.4, 3.6);
      clampFoot.position.set(dockRadius - 0.5, 2.2, side * 6.0);
      clampFoot.rotation.x = side * 0.35;
      pivot.add(clampFoot);

      // Creeping golden-amber bio-resin intake veins wrapping from the dock into the building skin
      const vein = new THREE.Mesh(this.cylGeo, resinMat);
      vein.scale.set(1.35, 7.2, 1.35);
      vein.position.set(dockRadius - 3.6, 5.4, side * 5.8);
      vein.rotation.x = side * 0.95;
      vein.rotation.z = 0.45;
      pivot.add(vein);
    }

    // Glowing resin seal pooling at the mouth of the receptor dock
    const mouthResin = new THREE.Mesh(this.sphereGeo, resinMat);
    mouthResin.scale.set(2.4, 2.1, 3.8);
    mouthResin.position.set(dockRadius + 2.0, 2.5, 0);
    pivot.add(mouthResin);

    // Extra custom skin integration for Defensive Turret: twin diagonal armored cheek plates
    // + ascending resin feeder conduits seamlessly bridging the dock into the turret tower base
    if (type === 'turret') {
      for (const side of [-1, 1]) {
        const riser = new THREE.Mesh(this.cylGeo, resinMat);
        riser.scale.set(1.2, 11.2, 1.2);
        riser.position.set(dockRadius - 6.8, 12.0, side * 4.2);
        riser.rotation.z = 0.52;
        riser.rotation.x = -side * 0.25;
        pivot.add(riser);

        const cheekPlate = new THREE.Mesh(this.boxGeo, armorMat);
        cheekPlate.scale.set(4.5, 7.2, 2.8);
        cheekPlate.position.set(dockRadius - 4.4, 9.5, side * 6.2);
        cheekPlate.rotation.y = side * -0.45;
        pivot.add(cheekPlate);
      }
    }

    // Subtle fortified perimeter ground glow ring (visible only when support is active!)
    const trimRing = new THREE.Mesh(this.bldgSelGeo, trimMat);
    trimRing.scale.set(dockRadius + 5.5, dockRadius + 5.5, 1);
    trimRing.position.y = 0.92;
    trimRing.visible = false;
    root.add(trimRing);

    return {
      pivot,
      resinMat,
      trimRing,
      trimMat,
      dockRadius,
    };
  }

  /**
   * Creates the 3D Viscous Armored Bio-Link ("Lien de Connexion Visqueux") faithful to
   * the 8-view turnaround sheet:
   *  - Built along local X from -12 to +12 (nominal length 24) so spanGroup.scale.x cleanly
   *    bridges cardinal (60px) or diagonal (84.8px) adjacent buildings with zero gaps
   *  - Glowing viscous golden-amber organic core tube bulging between 4 overlapping spiked
   *    dark obsidian-slate riveted carapace saddles, with oozing drips & ground puddles
   *  - 2 pairs of heavy angled riveted floor anchor clamps & spiked end flange collars
   *  - 3 traveling golden energy pulse orbs (active only!) + 1 damage-absorb surge orb
   */
  public createViscousBioLinkRig(castShadow = true): ViscousBioLinkRig {
    const root = new THREE.Group();
    const spanGroup = new THREE.Group();
    root.add(spanGroup);

    // Per-link cloned resin & pulse materials so each link independently reflects active vs dull ("terne")
    const resinMat = this.supportResinBaseMat.clone();
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const surgeMat = new THREE.MeshBasicMaterial({
      color: 0xffe484,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;

    // 1. Inner glowing viscous golden-amber organic core tube + oozing bulges & floor drips
    const resinCoreGroup = new THREE.Group();
    resinCoreGroup.position.y = 5.4;
    spanGroup.add(resinCoreGroup);

    const innerTube = new THREE.Mesh(this.cylGeo, resinMat);
    innerTube.scale.set(4.95, 24.6, 4.95);
    innerTube.rotation.z = Math.PI * 0.5;
    innerTube.castShadow = castShadow;
    resinCoreGroup.add(innerTube);

    // Swelling golden viscous resin joints exposed between the 4 dark carapace saddles
    for (const gx of [-5.2, 0, 5.2]) {
      const jointSwell = new THREE.Mesh(this.sphereGeo, resinMat);
      jointSwell.scale.set(2.1, 4.6, 5.35);
      jointSwell.position.set(gx, 0.25, 0);
      resinCoreGroup.add(jointSwell);
    }

    // Bulging viscous amber lobes & dripping strands reaching ground puddles beneath the armor saddles
    const bulgeXs = [-7.8, -2.6, 2.6, 7.8];
    for (let bi = 0; bi < bulgeXs.length; bi++) {
      const bx = bulgeXs[bi];
      for (const side of [-1, 1]) {
        const bulge = new THREE.Mesh(this.sphereGeo, resinMat);
        bulge.scale.set(2.85, 2.55, 2.35);
        bulge.position.set(bx, -1.1, side * 4.55);
        resinCoreGroup.add(bulge);

        // Oozing vertical resin drip down onto a small ground puddle
        if ((bi + (side > 0 ? 1 : 0)) % 2 === 0) {
          const drip = new THREE.Mesh(this.cylGeo, resinMat);
          drip.scale.set(0.82, 4.8, 0.82);
          drip.position.set(bx, -3.1, side * 4.95);
          resinCoreGroup.add(drip);

          const puddle = new THREE.Mesh(this.cylGeo, resinMat);
          puddle.scale.set(2.35, 0.55, 2.35);
          puddle.position.set(bx, -5.15, side * 5.15);
          resinCoreGroup.add(puddle);
        }
      }
    }

    // 2. 4 Overlapping curved dorsal dark forged-chitin riveted carapace saddles (high-mounted so lower resin oozes visibly)
    const plateXs = [-7.8, -2.6, 2.6, 7.8];
    for (const px of plateXs) {
      const saddle = new THREE.Mesh(this.cylGeo, armorMat);
      saddle.scale.set(4.55, 3.65, 5.1);
      saddle.rotation.z = Math.PI * 0.5;
      saddle.position.set(px, 7.35, 0);
      saddle.castShadow = castShadow;
      saddle.receiveShadow = true;
      spanGroup.add(saddle);

      // Raised riveted dorsal ridge arch
      const ridge = new THREE.Mesh(this.ringGeo, armorHiMat);
      ridge.rotation.y = Math.PI * 0.5;
      ridge.scale.set(4.75, 4.75, 2.8);
      ridge.position.set(px, 7.3, 0);
      spanGroup.add(ridge);

      // Center curved dorsal chitin spike
      const dorsalSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      dorsalSpike.scale.set(1.85, 4.9, 1.85);
      dorsalSpike.position.set(px, 12.1, 0);
      dorsalSpike.rotation.z = -0.18;
      dorsalSpike.castShadow = castShadow;
      spanGroup.add(dorsalSpike);

      // Twin lateral armor spikes
      for (const side of [-1, 1]) {
        const latSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
        latSpike.scale.set(1.45, 3.6, 1.45);
        latSpike.position.set(px, 10.2, side * 3.8);
        latSpike.rotation.x = side * 0.72;
        spanGroup.add(latSpike);
      }
    }

    // 3. Heavy angled riveted floor anchor clamps on both flanks (matching Front/Side/Top views)
    for (const cx of [-6.0, 6.0]) {
      for (const side of [-1, 1]) {
        const clampLeg = new THREE.Mesh(this.boxGeo, armorHiMat);
        clampLeg.scale.set(3.8, 5.0, 3.6);
        clampLeg.position.set(cx, 2.5, side * 5.6);
        clampLeg.rotation.x = side * 0.34;
        clampLeg.castShadow = castShadow;
        clampLeg.receiveShadow = true;
        spanGroup.add(clampLeg);

        const footPad = new THREE.Mesh(this.boxGeo, armorMat);
        footPad.scale.set(4.8, 1.35, 3.2);
        footPad.position.set(cx, 0.68, side * 7.2);
        footPad.receiveShadow = true;
        spanGroup.add(footPad);
      }
    }

    // 4. Spiked bronze end flange collars at -11.5 and +11.5
    for (const ex of [-11.5, 11.5]) {
      const flange = new THREE.Mesh(this.ringGeo, bronzeMat);
      flange.rotation.y = Math.PI * 0.5;
      flange.scale.set(5.4, 5.4, 3.6);
      flange.position.set(ex, 5.5, 0);
      spanGroup.add(flange);

      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2 + Math.PI / 4;
        const rimSpike = new THREE.Mesh(this.spikeGeo, bronzeMat);
        rimSpike.scale.set(1.1, 2.4, 1.1);
        rimSpike.position.set(ex, 5.5 + Math.cos(sa) * 5.4, Math.sin(sa) * 5.4);
        rimSpike.rotation.x = sa;
        spanGroup.add(rimSpike);
      }
    }

    // 5. 3 Active Traveling Golden Energy Pulse Beads + 1 Damage-Absorb Surge Orb
    const createPulseBead = () => {
      const bead = new THREE.Mesh(this.ringGeo, pulseMat);
      bead.rotation.y = Math.PI * 0.5;
      bead.scale.set(5.9, 5.9, 4.6);
      bead.position.set(0, 5.5, 0);
      bead.visible = false;
      spanGroup.add(bead);
      return bead;
    };
    const pulseBeads: [THREE.Mesh, THREE.Mesh, THREE.Mesh] = [
      createPulseBead(),
      createPulseBead(),
      createPulseBead(),
    ];

    const surgeOrb = new THREE.Mesh(this.sphereGeo, surgeMat);
    surgeOrb.scale.set(4.8, 6.2, 6.2);
    surgeOrb.position.set(0, 5.5, 0);
    surgeOrb.visible = false;
    spanGroup.add(surgeOrb);

    return {
      root,
      spanGroup,
      resinCoreGroup,
      resinMat,
      pulseBeads,
      pulseMat,
      surgeOrb,
      surgeMat,
    };
  }

  /**
   * Builds the 3D Storage Facility ("Bâtiment de Stockage / Grenier") faithful to the 8-view turnaround sheet:
   *  - Carved clay-stone circular foundation with 5 radial hooded tunnel arches, stepped wooden ramps,
   *    heavy round wooden front vault gate framed by curved chitin mandible buttress claws & lower amber pods
   *  - Twin tall vertical ribbed timber/clay storage silos topped by spiked dark riveted dome caps
   *    plus 2 tall narrow vent chimneys rising behind the central cap
   *  - 3 massive breathing golden-amber honeycomb nectar bladders laced with dark forged-chitin hexagonal webbing
   *  - Heaving central spiked dark riveted carapace cap with overlapping segmented rear dorsal armor cascade
   *  - Left-flank timber scaffolding tower with an angled pulley crane boom & dangling swaying nectar bucket
   */
  private buildStorageDepotHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    storageDepot: StorageDepotRigParts;
    pulseCore: THREE.Object3D;
  } {
    const nectarMat = this.supportResinBaseMat.clone();
    nectarMat.color.setHex(0xf59e0b);
    nectarMat.emissive.setHex(0xc25904);
    nectarMat.emissiveIntensity = 0.85;
    nectarMat.roughness = 0.16;
    nectarMat.clearcoat = 0.9;

    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc845,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const goldMat = this.queenGoldMat;

    // -------------------------------------------------------------------------
    // STAGE 1: CARVED CLAY FOUNDATION, RADIAL TUNNEL ARCHES & FRONT VAULT DOOR
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    root.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(24.5, 8.8, 24.5);
    plinth.position.y = 4.4;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const coreBody = new THREE.Mesh(this.cylGeo, clayMat);
    coreBody.scale.set(17.5, 16.5, 17.5);
    coreBody.position.y = 12.2;
    coreBody.castShadow = castShadow;
    foundationGroup.add(coreBody);

    // Front (+Z) heavy round double-door wooden vault gate + ramp + curved chitin claws
    const frontArch = new THREE.Mesh(this.cylGeo, armorMat);
    frontArch.scale.set(8.0, 6.2, 8.0);
    frontArch.rotation.x = Math.PI * 0.5;
    frontArch.position.set(0, 6.4, 21.0);
    frontArch.castShadow = castShadow;
    foundationGroup.add(frontArch);

    const vaultDoor = new THREE.Mesh(this.cylGeo, bronzeMat);
    vaultDoor.scale.set(6.4, 1.4, 6.4);
    vaultDoor.rotation.x = Math.PI * 0.5;
    vaultDoor.position.set(0, 6.2, 23.6);
    foundationGroup.add(vaultDoor);

    const doorSeamV = new THREE.Mesh(this.boxGeo, darkMat);
    doorSeamV.scale.set(0.85, 11.4, 0.9);
    doorSeamV.position.set(0, 6.2, 24.1);
    foundationGroup.add(doorSeamV);

    const doorSeamH = new THREE.Mesh(this.boxGeo, darkMat);
    doorSeamH.scale.set(11.4, 0.9, 0.9);
    doorSeamH.position.set(0, 6.2, 24.1);
    foundationGroup.add(doorSeamH);

    // Stepped wooden ramp leading into front vault gate
    for (let st = 0; st < 3; st++) {
      const step = new THREE.Mesh(this.boxGeo, clayMat);
      step.scale.set(9.2 - st * 0.5, 1.15, 3.0);
      step.position.set(0, 0.6 + st * 0.85, 27.6 - st * 2.1);
      step.receiveShadow = true;
      foundationGroup.add(step);
    }

    // Twin articulated curved chitin mandible buttress claws gripping the front vault gate
    const buildVaultClaw = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 6.8, 8.2, 22.8);
      foundationGroup.add(pivot);

      const upperSeg = new THREE.Mesh(this.boxGeo, armorHiMat);
      upperSeg.scale.set(2.3, 6.4, 2.6);
      upperSeg.position.set(side * 2.2, -1.8, 1.2);
      upperSeg.rotation.z = side * 0.52;
      upperSeg.rotation.x = 0.28;
      upperSeg.castShadow = castShadow;
      pivot.add(upperSeg);

      const clawTip = new THREE.Mesh(this.spikeGeo, bronzeMat);
      clawTip.scale.set(1.6, 6.2, 1.6);
      clawTip.position.set(side * 3.8, -6.2, 2.6);
      clawTip.rotation.z = side * 0.24;
      clawTip.rotation.x = Math.PI + 0.25;
      pivot.add(clawTip);
      return pivot;
    };
    const leftClawPivot = buildVaultClaw(-1);
    const rightClawPivot = buildVaultClaw(1);

    // 4 Radial hooded perimeter tunnel portals with stepped ramps (sides & rear)
    const portalAngles = [Math.PI * 0.36, -Math.PI * 0.36, Math.PI * 0.78, -Math.PI * 0.78];
    for (const pa of portalAngles) {
      const pg = new THREE.Group();
      pg.rotation.y = pa;
      foundationGroup.add(pg);

      const hood = new THREE.Mesh(this.cylGeo, armorMat);
      hood.scale.set(6.0, 6.2, 6.0);
      hood.rotation.x = Math.PI * 0.5;
      hood.position.set(0, 5.2, 21.0);
      hood.castShadow = castShadow;
      pg.add(hood);

      const cavity = new THREE.Mesh(this.cylGeo, darkMat);
      cavity.scale.set(4.3, 1.4, 4.3);
      cavity.rotation.x = Math.PI * 0.5;
      cavity.position.set(0, 4.8, 23.8);
      pg.add(cavity);

      const hoodSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      hoodSp.scale.set(1.4, 3.6, 1.4);
      hoodSp.position.set(0, 11.4, 21.2);
      hoodSp.rotation.x = 0.25;
      pg.add(hoodSp);

      for (let st = 0; st < 2; st++) {
        const step = new THREE.Mesh(this.boxGeo, clayMat);
        step.scale.set(7.2, 1.0, 2.8);
        step.position.set(0, 0.55 + st * 0.75, 26.8 - st * 2.0);
        pg.add(step);
      }
    }

    // 2 Lower flank golden amber reserve pods tucked cleanly between portals (matching Rear/Side views)
    for (const side of [-1, 1]) {
      const lowerPod = new THREE.Mesh(this.sphereGeo, nectarMat);
      lowerPod.scale.set(4.8, 6.6, 4.8);
      lowerPod.position.set(side * 16.2, 6.4, -12.6);
      foundationGroup.add(lowerPod);

      const podCage = new THREE.Mesh(this.ringGeo, armorMat);
      podCage.scale.set(4.9, 6.4, 1.4);
      podCage.position.set(side * 16.2, 6.4, -12.6);
      podCage.rotation.y = side * 0.65;
      foundationGroup.add(podCage);
    }

    // -------------------------------------------------------------------------
    // STAGE 2: TWIN TALL RIBBED SILO TOWERS & DUAL VENT CHIMNEYS
    // -------------------------------------------------------------------------
    const silosGroup = new THREE.Group();
    root.add(silosGroup);

    const siloPositions: [number, number][] = [
      [-13.4, -5.8],
      [13.4, -5.8],
    ];
    for (const [sx, sz] of siloPositions) {
      const siloCol = new THREE.Mesh(this.cylGeo, clayMat);
      siloCol.scale.set(6.4, 22.5, 6.4);
      siloCol.position.set(sx, 17.5, sz);
      siloCol.castShadow = castShadow;
      siloCol.receiveShadow = true;
      silosGroup.add(siloCol);

      // 3 bronze/chitin structural hoop bands wrapping each cylindrical silo
      for (const hy of [11.5, 18.0, 24.5]) {
        const hoop = new THREE.Mesh(this.ringGeo, bronzeMat);
        hoop.rotation.x = Math.PI * 0.5;
        hoop.scale.set(6.6, 6.6, 2.2);
        hoop.position.set(sx, hy, sz);
        silosGroup.add(hoop);
      }

      // Spiked dark obsidian-slate riveted silo dome cap
      const siloDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
      siloDome.scale.set(6.9, 6.4, 6.9);
      siloDome.position.set(sx, 28.2, sz);
      siloDome.castShadow = castShadow;
      silosGroup.add(siloDome);

      const topSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      topSp.scale.set(1.2, 3.6, 1.2);
      topSp.position.set(sx, 35.4, sz);
      silosGroup.add(topSp);

      for (let ki = 0; ki < 4; ki++) {
        const ka = (ki / 4) * Math.PI * 2 + Math.PI * 0.25;
        const rimSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
        rimSp.scale.set(1.0, 2.8, 1.0);
        rimSp.position.set(sx + Math.cos(ka) * 5.2, 31.6, sz + Math.sin(ka) * 5.2);
        rimSp.rotation.z = -Math.cos(ka) * 0.55;
        rimSp.rotation.x = Math.sin(ka) * 0.55;
        silosGroup.add(rimSp);
      }
    }

    // 2 Tall narrow stone/bronze exhaust vent chimneys rising behind the central crown
    for (const side of [-1, 1]) {
      const chimney = new THREE.Mesh(this.cylGeo, clayMat);
      chimney.scale.set(2.05, 18.0, 2.05);
      chimney.position.set(side * 5.2, 32.5, -10.4);
      chimney.castShadow = castShadow;
      silosGroup.add(chimney);

      const chimneyRim = new THREE.Mesh(this.ringGeo, bronzeMat);
      chimneyRim.rotation.x = Math.PI * 0.5;
      chimneyRim.scale.set(2.45, 2.45, 2.4);
      chimneyRim.position.set(side * 5.2, 41.2, -10.4);
      silosGroup.add(chimneyRim);
    }

    // -------------------------------------------------------------------------
    // STAGE 3: 3 MASSIVE BREATHING HONEYCOMB-AMBER NECTAR BLADDERS
    // -------------------------------------------------------------------------
    const sacsGroup = new THREE.Group();
    root.add(sacsGroup);

    const buildHoneycombBladder = (
      x: number,
      y: number,
      z: number,
      rx: number,
      ry: number,
      rz: number,
      yaw: number
    ): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.rotation.y = yaw;
      sacsGroup.add(pivot);

      // Glowing molten honey-amber ovoid core
      const core = new THREE.Mesh(this.sphereGeo, nectarMat);
      core.scale.set(rx, ry, rz);
      core.castShadow = castShadow;
      pivot.add(core);

      // Sculpted protruding golden honeycomb cell lobes catching highlights across the face
      const cellOffsets: [number, number, number, number][] = [
        [0, 0.15, 0.72, 0.42],
        [-0.46, 0.32, 0.58, 0.36],
        [0.46, 0.32, 0.58, 0.36],
        [-0.44, -0.32, 0.62, 0.36],
        [0.44, -0.32, 0.62, 0.36],
        [0, 0.62, 0.42, 0.34],
        [0, -0.52, 0.55, 0.34],
      ];
      for (const [cx, cy, cz, cs] of cellOffsets) {
        const cell = new THREE.Mesh(this.sphereGeo, nectarMat);
        cell.scale.set(rx * cs, ry * cs, rz * cs * 0.85);
        cell.position.set(cx * rx, cy * ry, cz * rz);
        pivot.add(cell);
      }

      // Dark forged-chitin & bronze interlaced honeycomb rib lattice wrapping the bladder
      const ribAngles: [number, number, number][] = [
        [0, 0, 0],
        [0, Math.PI * 0.33, 0.25],
        [0, -Math.PI * 0.33, -0.25],
        [Math.PI * 0.5, 0, 0],
      ];
      for (const [ax, ay, az] of ribAngles) {
        const rib = new THREE.Mesh(this.ringGeo, armorMat);
        rib.scale.set(rx * 1.03, ry * 1.03, 1.8);
        rib.rotation.set(ax, ay, az);
        pivot.add(rib);
      }
      return pivot;
    };

    const sacPivots: [THREE.Group, THREE.Group, THREE.Group] = [
      buildHoneycombBladder(0, 18.2, 10.2, 10.4, 10.6, 8.8, 0),
      buildHoneycombBladder(11.6, 17.2, 2.2, 8.6, 9.4, 8.2, Math.PI * 0.44),
      buildHoneycombBladder(-11.4, 17.2, 2.2, 8.6, 9.4, 8.2, -Math.PI * 0.44),
    ];

    // -------------------------------------------------------------------------
    // STAGE 4: HEAVING SPIKED CENTRAL CARAPACE CAP & REAR DORSAL ARMOR CASCADE
    // -------------------------------------------------------------------------
    const crownGroup = new THREE.Group();
    crownGroup.position.y = 26.8;
    root.add(crownGroup);

    const centralCap = new THREE.Mesh(this.domeMoundGeo, armorMat);
    centralCap.scale.set(11.8, 10.2, 11.8);
    centralCap.castShadow = castShadow;
    crownGroup.add(centralCap);

    const apexVent = new THREE.Mesh(this.ringGeo, armorHiMat);
    apexVent.rotation.x = Math.PI * 0.5;
    apexVent.scale.set(4.0, 4.0, 2.4);
    apexVent.position.y = 9.8;
    crownGroup.add(apexVent);

    const apexCavity = new THREE.Mesh(this.cylGeo, darkMat);
    apexCavity.scale.set(3.2, 1.4, 3.2);
    apexCavity.position.y = 9.2;
    crownGroup.add(apexCavity);

    // 6 curved crown horn spikes around central cap
    for (let hi = 0; hi < 6; hi++) {
      const ha = (hi / 6) * Math.PI * 2 + Math.PI / 6;
      const horn = new THREE.Mesh(this.spikeGeo, armorHiMat);
      horn.scale.set(1.6, 5.6, 1.6);
      horn.position.set(Math.cos(ha) * 7.8, 7.6, Math.sin(ha) * 7.8);
      horn.rotation.z = -Math.cos(ha) * 0.42;
      horn.rotation.x = Math.sin(ha) * 0.42;
      horn.castShadow = castShadow;
      crownGroup.add(horn);
    }

    // Overlapping segmented rear beetle dorsal armor cascade sweeping down the back (-Z)
    for (let ri = 0; ri < 4; ri++) {
      const plate = new THREE.Mesh(this.domeMoundGeo, ri % 2 === 0 ? armorMat : armorHiMat);
      const pw = 10.6 - ri * 1.15;
      plate.scale.set(pw, 5.6 - ri * 0.5, 6.4);
      plate.position.set(0, 1.8 - ri * 4.4, -7.8 - ri * 3.8);
      plate.rotation.x = -0.34 - ri * 0.08;
      plate.castShadow = castShadow;
      crownGroup.add(plate);

      const ridgeSp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      ridgeSp.scale.set(1.25, 3.6, 1.25);
      ridgeSp.position.set(0, 5.2 - ri * 4.4, -8.8 - ri * 3.8);
      ridgeSp.rotation.x = -0.45;
      crownGroup.add(ridgeSp);
    }

    // -------------------------------------------------------------------------
    // STAGE 5: LEFT-FLANK TIMBER SCAFFOLDING & SWAYING PULLEY CRANE WITH BUCKET
    // -------------------------------------------------------------------------
    const craneGroup = new THREE.Group();
    craneGroup.position.set(-20.4, 0, 3.6);
    root.add(craneGroup);

    const craneVisual = new THREE.Group();
    craneVisual.scale.setScalar(1.2);
    craneGroup.add(craneVisual);

    // Wooden scaffolding posts & platform deck
    for (const px of [-2.4, 2.4]) {
      for (const pz of [-3.0, 3.0]) {
        const post = new THREE.Mesh(this.cylGeo, clayMat);
        post.scale.set(0.85, 16.5, 0.85);
        post.position.set(px, 8.2, pz);
        post.castShadow = castShadow;
        craneVisual.add(post);
      }
    }
    const deck = new THREE.Mesh(this.boxGeo, bronzeMat);
    deck.scale.set(6.8, 1.1, 7.6);
    deck.position.set(0, 11.2, 0);
    craneVisual.add(deck);

    // Diagonal cross-brace timber strut
    const brace = new THREE.Mesh(this.boxGeo, clayMat);
    brace.scale.set(0.9, 13.0, 0.9);
    brace.position.set(-2.4, 6.2, 0);
    brace.rotation.x = 0.55;
    craneVisual.add(brace);

    // Pivoting angled pulley crane boom arm extending outward (-X)
    const craneBoomPivot = new THREE.Group();
    craneBoomPivot.position.set(0.8, 16.2, 0);
    craneVisual.add(craneBoomPivot);

    const boomArm = new THREE.Mesh(this.boxGeo, bronzeMat);
    boomArm.scale.set(13.5, 1.35, 1.35);
    boomArm.position.set(-5.8, 3.2, 0);
    boomArm.rotation.z = -0.46;
    boomArm.castShadow = castShadow;
    craneBoomPivot.add(boomArm);

    const boomStrut = new THREE.Mesh(this.boxGeo, clayMat);
    boomStrut.scale.set(8.6, 0.9, 0.9);
    boomStrut.position.set(-4.2, -0.5, 0);
    boomStrut.rotation.z = 0.42;
    craneBoomPivot.add(boomStrut);

    // Dangling rope & swaying nectar bucket hanging from the crane tip
    const bucketPivot = new THREE.Group();
    bucketPivot.position.set(-11.4, 6.0, 0);
    craneBoomPivot.add(bucketPivot);

    const rope = new THREE.Mesh(this.cylGeo, darkMat);
    rope.scale.set(0.28, 8.8, 0.28);
    rope.position.y = -4.4;
    bucketPivot.add(rope);

    const bucketTub = new THREE.Mesh(this.cylGeo, bronzeMat);
    bucketTub.scale.set(2.4, 2.8, 2.4);
    bucketTub.position.y = -9.6;
    bucketTub.castShadow = castShadow;
    bucketPivot.add(bucketTub);

    const bucketNectar = new THREE.Mesh(this.sphereGeo, nectarMat);
    bucketNectar.scale.set(2.0, 1.3, 2.0);
    bucketNectar.position.y = -8.2;
    bucketPivot.add(bucketNectar);

    // -------------------------------------------------------------------------
    // UPGRADING CALIBRATION FORGE RINGS & 5-STAGE CONSTRUCTION RINGS
    // -------------------------------------------------------------------------
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    const upgradeRingA = new THREE.Group();
    upgradeRingA.rotation.x = Math.PI * 0.5;
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(24.0, 24.0, 5.4);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingB.rotation.x = Math.PI * 0.5;
    upgradeRingB.scale.set(17.5, 17.5, 4.0);
    upgradeRingB.position.y = 26.5;
    upgradeGroup.add(upgradeRingB);

    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(this.crystalGeo, goldMat);
      gem.scale.set(2.0, 3.4, 2.0);
      gem.rotation.x = -Math.PI * 0.5;
      gem.position.set(Math.cos(ua) * 24.2, Math.sin(ua) * 24.2, 0);
      upgradeRingA.add(gem);

      const pillar = new THREE.Mesh(this.cylGeo, upgradeRingMat);
      pillar.scale.set(0.9, 34, 0.9);
      pillar.position.set(Math.cos(ua) * 24.5, 18.0, Math.sin(ua) * 24.5);
      upgradeGroup.add(pillar);
    }

    const constructRing = new THREE.Mesh(this.ringGeo, constructRingMat);
    constructRing.rotation.x = Math.PI * 0.5;
    constructRing.scale.set(26.0, 26.0, 3.8);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(30.0, 30.0, 1);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      storageDepot: {
        foundationGroup,
        silosGroup,
        sacsGroup,
        sacPivots,
        crownGroup,
        leftClawPivot,
        rightClawPivot,
        craneGroup,
        craneBoomPivot,
        bucketPivot,
        nectarMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: crownGroup,
    };
  }

  /**
   * Builds the 3D Soldier Barracks 1x1 ("Bâtiment des Soldats 1x1") faithful to the 8-view turnaround sheet:
   *  - Fortified circular clay-stone plinth with 5 radial dark-hooded tunnel arches & stepped ramps
   *  - Sculpted clay drum with lower slit windows and glowing golden-amber barred "angry eyes" clerestory
   *  - Heavy overlapping dark obsidian-slate riveted carapace dome with circular ringed dorsal crater,
   *    overlapping segmented rear beetle dorsal armor cascade, and 2 concentric rings of curved war horns
   *  - Fierce front insectoid ant-head war gateway with snarling armored brow, upper fangs,
   *    and twin articulated long curved front mandible legs gripping the ground
   *  - Dedicated Incubating Soldier Egg Cradle right beside the front gateway: visible growing,
   *    throbbing, wobbling soldier egg whenever a soldier ant is in production + hatch flash burst!
   */
  private buildSoldierChamberHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    soldierChamber: SoldierChamberRigParts;
    pulseCore: THREE.Object3D;
  } {
    const eyeMat = this.supportGrilleBaseMat.clone();
    eyeMat.color.setHex(0xffd25a);
    eyeMat.emissive.setHex(0xf59e0b);
    eyeMat.emissiveIntensity = 1.4;

    const eggMat = this.supportResinBaseMat.clone();
    eggMat.color.setHex(0xf0a84b);
    eggMat.emissive.setHex(0xc2410c);
    eggMat.emissiveIntensity = 0.72;
    eggMat.roughness = 0.2;
    eggMat.clearcoat = 0.92;

    const eggRingMat = new THREE.MeshBasicMaterial({
      color: 0xff7849,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hatchFlashMat = new THREE.MeshBasicMaterial({
      color: 0xffcc66,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xffa63d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const goldMat = this.queenGoldMat;

    // -------------------------------------------------------------------------
    // STAGE 1: CIRCULAR CLAY-STONE WAR PLINTH & 5 RADIAL HOODED ARCH DOORS
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    root.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(23.5, 9.2, 23.5);
    plinth.position.y = 4.6;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const doorAngles = [
      Math.PI * 0.36,
      -Math.PI * 0.36,
      Math.PI * 0.7,
      -Math.PI * 0.7,
      Math.PI,
    ];
    for (const da of doorAngles) {
      const dg = new THREE.Group();
      dg.rotation.y = da;
      foundationGroup.add(dg);

      const hood = new THREE.Mesh(this.cylGeo, armorMat);
      hood.scale.set(6.2, 6.6, 6.2);
      hood.rotation.x = Math.PI * 0.5;
      hood.position.set(0, 5.4, 20.0);
      hood.castShadow = castShadow;
      dg.add(hood);

      const doorSlab = new THREE.Mesh(this.cylGeo, bronzeMat);
      doorSlab.scale.set(4.5, 1.4, 4.5);
      doorSlab.rotation.x = Math.PI * 0.5;
      doorSlab.position.set(0, 4.9, 23.0);
      dg.add(doorSlab);

      const hoodSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      hoodSp.scale.set(1.35, 3.6, 1.35);
      hoodSp.position.set(0, 11.4, 20.4);
      hoodSp.rotation.x = 0.25;
      dg.add(hoodSp);

      for (let st = 0; st < 2; st++) {
        const step = new THREE.Mesh(this.boxGeo, clayMat);
        step.scale.set(7.4, 1.0, 2.8);
        step.position.set(0, 0.55 + st * 0.75, 25.8 - st * 2.0);
        dg.add(step);
      }
    }

    // -------------------------------------------------------------------------
    // STAGE 2: SCULPTED CLAY WAR-DRUM & GLOWING "ANGRY EYES" CLERESTORY BAYS
    // -------------------------------------------------------------------------
    const drumGroup = new THREE.Group();
    root.add(drumGroup);

    const drum = new THREE.Mesh(this.cylGeo, clayMat);
    drum.scale.set(18.6, 13.5, 18.6);
    drum.position.y = 14.5;
    drum.castShadow = castShadow;
    drum.receiveShadow = true;
    drumGroup.add(drum);

    // Lower row of small recessed arched slit windows around left & right flanks
    for (let wi = 0; wi < 10; wi++) {
      const wa = (wi / 10) * Math.PI * 2;
      if (Math.abs(Math.sin(wa)) < 0.28) continue; // keep front portal & rear cascade clear
      const slit = new THREE.Mesh(this.boxGeo, eyeMat);
      slit.scale.set(1.2, 2.9, 1.2);
      slit.position.set(Math.cos(wa) * 18.6, 14.8, Math.sin(wa) * 18.6);
      slit.rotation.y = -wa;
      drumGroup.add(slit);
    }

    // Glowing golden-amber barred clerestory belt (front "angry eyes" + side furnace bays)
    const eyeBand = new THREE.Mesh(this.cylGeo, eyeMat);
    eyeBand.scale.set(18.95, 5.4, 18.95);
    eyeBand.position.y = 20.8;
    drumGroup.add(eyeBand);

    // Vertical iron grate bars + sculpted downward central nose-bridge forming fierce angry eyes at +Z
    for (let bi = 0; bi < 24; bi++) {
      const ba = (bi / 24) * Math.PI * 2;
      const bar = new THREE.Mesh(this.boxGeo, armorMat);
      bar.scale.set(0.75, 5.8, 1.45);
      bar.position.set(Math.sin(ba) * 19.15, 20.8, Math.cos(ba) * 19.15);
      bar.rotation.y = ba;
      drumGroup.add(bar);
    }

    // 5 heavy clay-chitin vertical corner piers framing the angry eyes and side bays
    for (const pa of [0, Math.PI * 0.34, -Math.PI * 0.34, Math.PI * 0.72, -Math.PI * 0.72]) {
      const pier = new THREE.Mesh(this.boxGeo, pa === 0 ? armorHiMat : clayMat);
      pier.scale.set(pa === 0 ? 3.5 : 3.2, 6.6, 3.2);
      pier.position.set(Math.sin(pa) * 19.2, 20.6, Math.cos(pa) * 19.2);
      pier.rotation.y = pa;
      drumGroup.add(pier);
    }

    // Slanted angry dark carapace brow ledges over the twin front eyes
    for (const side of [-1, 1]) {
      const browLedge = new THREE.Mesh(this.boxGeo, armorHiMat);
      browLedge.scale.set(9.0, 2.3, 3.6);
      browLedge.position.set(side * 5.3, 23.2, 18.6);
      browLedge.rotation.z = side * 0.25;
      browLedge.rotation.y = side * -0.22;
      drumGroup.add(browLedge);
    }

    // -------------------------------------------------------------------------
    // STAGE 3: HEAVING HORNED CARAPACE DOME + REAR OVERLAPPING DORSAL CASCADE
    // -------------------------------------------------------------------------
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 21.8;
    root.add(domeGroup);

    const mainDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
    mainDome.scale.set(19.6, 15.8, 19.6);
    mainDome.castShadow = castShadow;
    mainDome.receiveShadow = true;
    domeGroup.add(mainDome);

    // Raised riveted armor seam collar around lower dome rim
    const domeRim = new THREE.Mesh(this.ringGeo, armorHiMat);
    domeRim.rotation.x = Math.PI * 0.5;
    domeRim.scale.set(19.4, 19.4, 3.2);
    domeRim.position.y = 1.2;
    domeGroup.add(domeRim);

    // Ringed circular dorsal apex vent crater (matching Top/Dorsal view)
    const apexCrater = new THREE.Mesh(this.ringGeo, armorHiMat);
    apexCrater.rotation.x = Math.PI * 0.5;
    apexCrater.scale.set(5.4, 5.4, 2.8);
    apexCrater.position.y = 15.4;
    domeGroup.add(apexCrater);

    const apexHole = new THREE.Mesh(this.cylGeo, darkMat);
    apexHole.scale.set(4.2, 1.5, 4.2);
    apexHole.position.y = 14.8;
    domeGroup.add(apexHole);

    // Overlapping segmented rear armadillo/beetle dorsal armor cascade (-Z, matching Back 180° & Top views)
    for (let ri = 0; ri < 4; ri++) {
      const plate = new THREE.Mesh(this.domeMoundGeo, ri % 2 === 0 ? armorMat : armorHiMat);
      plate.scale.set(13.8 - ri * 1.4, 6.2 - ri * 0.4, 7.6);
      plate.position.set(0, 6.2 - ri * 4.2, -10.8 - ri * 3.4);
      plate.rotation.x = -0.35 - ri * 0.08;
      plate.castShadow = castShadow;
      domeGroup.add(plate);

      const spine = new THREE.Mesh(this.spikeGeo, bronzeMat);
      spine.scale.set(1.35, 3.8, 1.35);
      spine.position.set(0, 9.8 - ri * 4.2, -12.0 - ri * 3.4);
      spine.rotation.x = -0.52;
      domeGroup.add(spine);
    }

    // -------------------------------------------------------------------------
    // STAGE 5: TWO CONCENTRIC TIERS OF FIERCE CURVED WAR HORNS (child of domeGroup so they breathe!)
    // -------------------------------------------------------------------------
    const hornsGroup = new THREE.Group();
    domeGroup.add(hornsGroup);

    // Outer ring of 8 large curved dramatic war horns bristling above the carapace dome
    for (let hi = 0; hi < 8; hi++) {
      const ha = (hi / 8) * Math.PI * 2 + Math.PI / 8;
      const isFrontHorn = Math.cos(ha) > 0.35;
      const horn = new THREE.Mesh(this.spikeGeo, isFrontHorn ? this.mandibleMat : bronzeMat);
      horn.scale.set(isFrontHorn ? 2.8 : 2.45, isFrontHorn ? 13.8 : 11.4, isFrontHorn ? 2.8 : 2.45);
      horn.position.set(Math.sin(ha) * 16.6, 10.2, Math.cos(ha) * 16.6);
      horn.rotation.z = -Math.sin(ha) * 0.6;
      horn.rotation.x = Math.cos(ha) * 0.6;
      horn.castShadow = castShadow;
      hornsGroup.add(horn);
    }

    // 2 prominent forward-curving brow horns framing the angry eyes from high RTS pitch
    for (const side of [-1, 1]) {
      const frontHorn = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      frontHorn.scale.set(2.2, 9.8, 2.2);
      frontHorn.position.set(side * 8.2, 11.8, 14.5);
      frontHorn.rotation.z = -side * 0.42;
      frontHorn.rotation.x = 0.48;
      frontHorn.castShadow = castShadow;
      hornsGroup.add(frontHorn);
    }

    // Upper crown ring of 6 tall upward-curving apex spikes around dorsal crater
    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const crownSp = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      crownSp.scale.set(2.0, 9.4, 2.0);
      crownSp.position.set(Math.sin(ca) * 8.2, 15.6, Math.cos(ca) * 8.2);
      crownSp.rotation.z = -Math.sin(ca) * 0.3;
      crownSp.rotation.x = Math.cos(ca) * 0.3;
      crownSp.castShadow = castShadow;
      hornsGroup.add(crownSp);
    }

    // -------------------------------------------------------------------------
    // STAGE 4: FIERCE FRONT ANT-HEAD WAR GATEWAY & ARTICULATED MANDIBLE LEGS (+Z)
    // -------------------------------------------------------------------------
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0, 17.5);
    root.add(portalGroup);

    // Deep dark gaping war-tunnel entrance cavity
    const gateTunnel = new THREE.Mesh(this.cylGeo, armorMat);
    gateTunnel.scale.set(9.2, 9.5, 9.2);
    gateTunnel.rotation.x = Math.PI * 0.5;
    gateTunnel.position.set(0, 7.4, 3.2);
    gateTunnel.castShadow = castShadow;
    portalGroup.add(gateTunnel);

    const gateCavity = new THREE.Mesh(this.cylGeo, darkMat);
    gateCavity.scale.set(6.8, 2.2, 6.8);
    gateCavity.rotation.x = Math.PI * 0.5;
    gateCavity.position.set(0, 6.8, 7.6);
    portalGroup.add(gateCavity);

    // Snarling armored insectoid ant-head snout/brow jutting over the war gateway
    const browPivot = new THREE.Group();
    browPivot.position.set(0, 12.6, 4.5);
    portalGroup.add(browPivot);

    const snoutShell = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    snoutShell.scale.set(9.4, 6.4, 8.6);
    snoutShell.position.set(0, -0.8, 1.4);
    snoutShell.castShadow = castShadow;
    browPivot.add(snoutShell);

    const snoutCrest = new THREE.Mesh(this.spikeGeo, armorHiMat);
    snoutCrest.scale.set(1.8, 4.8, 1.8);
    snoutCrest.position.set(0, 5.2, 2.6);
    snoutCrest.rotation.x = 0.42;
    browPivot.add(snoutCrest);

    for (const side of [-1, 1]) {
      const browSp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      browSp.scale.set(1.4, 3.8, 1.4);
      browSp.position.set(side * 5.2, 3.2, 2.2);
      browSp.rotation.z = side * -0.58;
      browSp.rotation.x = 0.35;
      browPivot.add(browSp);
    }

    // Inner row of 4 sharp bronze-ivory upper portal fangs
    const fangsGroup = new THREE.Group();
    fangsGroup.position.set(0, -0.6, 5.6);
    browPivot.add(fangsGroup);

    const fangXs = [-3.6, -1.3, 1.3, 3.6];
    for (let fi = 0; fi < fangXs.length; fi++) {
      const fx = fangXs[fi];
      const outer = Math.abs(fx) > 2;
      const fang = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      fang.scale.set(outer ? 1.15 : 0.85, outer ? 4.4 : 3.0, outer ? 1.15 : 0.85);
      fang.position.set(fx, -1.8, outer ? 0.5 : 0.9);
      fang.rotation.x = Math.PI + 0.15;
      fang.rotation.z = fx * -0.06;
      fangsGroup.add(fang);
    }

    // Twin articulated long curved segmented front mandible legs plunging into the ground
    const buildFrontMandible = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 7.2, 10.6, 5.2);
      portalGroup.add(pivot);

      const upperJaw = new THREE.Mesh(this.cylGeo, armorHiMat);
      upperJaw.scale.set(2.8, 9.8, 2.8);
      upperJaw.position.set(side * 3.1, -2.8, 3.2);
      upperJaw.rotation.z = side * 0.54;
      upperJaw.rotation.x = 0.48;
      upperJaw.castShadow = castShadow;
      pivot.add(upperJaw);

      const jointRing = new THREE.Mesh(this.ringGeo, bronzeMat);
      jointRing.scale.set(3.0, 3.0, 2.5);
      jointRing.position.set(side * 5.2, -6.2, 5.8);
      jointRing.rotation.x = Math.PI * 0.4;
      pivot.add(jointRing);

      const lowerBlade = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      lowerBlade.scale.set(2.35, 11.2, 2.35);
      lowerBlade.position.set(side * 5.8, -9.2, 8.8);
      lowerBlade.rotation.x = Math.PI - 0.55;
      lowerBlade.rotation.z = side * 0.22;
      lowerBlade.castShadow = castShadow;
      pivot.add(lowerBlade);

      return pivot;
    };
    const leftMandiblePivot = buildFrontMandible(-1);
    const rightMandiblePivot = buildFrontMandible(1);

    // -------------------------------------------------------------------------
    // INCUBATING SOLDIER EGG CRADLE RIGHT BESIDE THE FRONT WAR ENTRANCE
    // -------------------------------------------------------------------------
    const eggCradleGroup = new THREE.Group();
    eggCradleGroup.position.set(18.5, 0, 17.5);
    eggCradleGroup.visible = false;
    root.add(eggCradleGroup);

    // Organic dark-chitin & warm bronze nest cradle cup holding the incubating soldier egg
    const cradleCup = new THREE.Mesh(this.ringGeo, armorMat);
    cradleCup.rotation.x = Math.PI * 0.5;
    cradleCup.scale.set(6.8, 6.8, 3.6);
    cradleCup.position.y = 1.6;
    cradleCup.receiveShadow = true;
    eggCradleGroup.add(cradleCup);

    const cradleBed = new THREE.Mesh(this.cylGeo, bronzeMat);
    cradleBed.scale.set(6.2, 1.4, 6.2);
    cradleBed.position.y = 0.75;
    eggCradleGroup.add(cradleBed);

    // Glowing crimson-amber incubation halo around the cradle
    const eggRingMesh = new THREE.Mesh(this.bldgSelGeo, eggRingMat);
    eggRingMesh.scale.set(11.5, 11.5, 1);
    eggRingMesh.position.y = 1.05;
    eggCradleGroup.add(eggRingMesh);

    // Plump glossy translucent Soldier Ant Egg pivoting from the cradle base
    const eggPivot = new THREE.Group();
    eggPivot.position.y = 1.4;
    eggCradleGroup.add(eggPivot);

    const eggShell = new THREE.Mesh(this.sphereGeo, eggMat);
    eggShell.scale.set(5.4, 7.6, 5.4);
    eggShell.position.y = 6.2;
    eggShell.castShadow = castShadow;
    eggPivot.add(eggShell);

    // Crisp dark-chitin larval vein bands wrapping the incubating egg
    for (let vi = 0; vi < 3; vi++) {
      const vein = new THREE.Mesh(this.ringGeo, armorMat);
      vein.scale.set(5.55, 7.55, 1.25);
      vein.position.y = 6.2;
      vein.rotation.y = (vi / 3) * Math.PI;
      vein.rotation.z = (vi - 1) * 0.25;
      eggPivot.add(vein);
    }

    // Subtle dark embryonic soldier silhouette core tucked inside the upper egg
    const embryoCore = new THREE.Mesh(this.sphereGeo, darkMat);
    embryoCore.scale.set(2.4, 3.6, 2.4);
    embryoCore.position.set(0, 6.4, 0.8);
    eggPivot.add(embryoCore);

    // Expanding golden-crimson hatch burst aura
    const hatchFlashMesh = new THREE.Mesh(this.sphereGeo, hatchFlashMat);
    hatchFlashMesh.scale.set(9.5, 10.5, 9.5);
    hatchFlashMesh.position.y = 7.0;
    hatchFlashMesh.visible = false;
    eggCradleGroup.add(hatchFlashMesh);

    // -------------------------------------------------------------------------
    // UPGRADING CALIBRATION FORGE RINGS & 5-STAGE CONSTRUCTION RINGS
    // -------------------------------------------------------------------------
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    const upgradeRingA = new THREE.Group();
    upgradeRingA.rotation.x = Math.PI * 0.5;
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(22.8, 22.8, 5.4);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.ringGeo, upgradeRingMat);
    upgradeRingB.rotation.x = Math.PI * 0.5;
    upgradeRingB.scale.set(16.6, 16.6, 4.0);
    upgradeRingB.position.y = 25.0;
    upgradeGroup.add(upgradeRingB);

    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(this.crystalGeo, goldMat);
      gem.scale.set(2.0, 3.4, 2.0);
      gem.rotation.x = -Math.PI * 0.5;
      gem.position.set(Math.cos(ua) * 23.0, Math.sin(ua) * 23.0, 0);
      upgradeRingA.add(gem);

      const pillar = new THREE.Mesh(this.cylGeo, upgradeRingMat);
      pillar.scale.set(0.9, 32, 0.9);
      pillar.position.set(Math.cos(ua) * 23.4, 17.5, Math.sin(ua) * 23.4);
      upgradeGroup.add(pillar);
    }

    const constructRing = new THREE.Mesh(this.ringGeo, constructRingMat);
    constructRing.rotation.x = Math.PI * 0.5;
    constructRing.scale.set(25.0, 25.0, 3.8);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(29.0, 29.0, 1);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      soldierChamber: {
        foundationGroup,
        drumGroup,
        domeGroup,
        portalGroup,
        browPivot,
        leftMandiblePivot,
        rightMandiblePivot,
        fangsGroup,
        hornsGroup,
        eyeMat,
        eggCradleGroup,
        eggPivot,
        eggMat,
        eggRingMesh,
        eggRingMat,
        hatchFlashMesh,
        hatchFlashMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: domeGroup,
    };
  }

  /**
   * Creates the redesigned 3D Turret Projectile: a spinning Bio-Amber Barbed Venom Bolt
   * with a glowing molten-amber crystal spearhead, incandescent tip, 3 swept-back forged-chitin
   * stabilizing barbs, and a blazing golden-amber plasma wake cone.
   * Zero per-bolt material allocations (all geometries & materials shared on ColonyModelLibrary).
   */
  public createTurretBoltRig(): TurretBoltRig {
    const root = new THREE.Group();
    const spinGroup = new THREE.Group();
    spinGroup.scale.setScalar(1.32);
    root.add(spinGroup);

    // Molten-amber faceted spearhead core pointing along +X
    const spearCore = new THREE.Mesh(this.turretBoltCoreGeo, this.turretBoltCoreMat);
    spinGroup.add(spearCore);

    // Bright incandescent golden-white nose point
    const hotTip = new THREE.Mesh(this.sphereGeo, this.turretBoltTipMat);
    hotTip.scale.set(3.4, 1.45, 1.45);
    hotTip.position.set(4.5, 0, 0);
    spinGroup.add(hotTip);

    // 3 Swept-back dark forged-chitin stabilizing barbs arranged symmetrically (0°, 120°, 240°)
    for (let i = 0; i < 3; i++) {
      const finHolder = new THREE.Group();
      finHolder.rotation.x = (i / 3) * Math.PI * 2;
      spinGroup.add(finHolder);

      const barb = new THREE.Mesh(this.spikeGeo, this.queenArmorHighlightMat);
      barb.scale.set(1.75, 7.2, 0.65);
      barb.position.set(-2.8, 2.5, 0);
      barb.rotation.z = 1.05; // swept sharply backward
      finHolder.add(barb);
    }

    // Glowing golden-amber collar ring behind the spearhead
    const energyCollar = new THREE.Mesh(this.ringGeo, this.turretBoltTipMat);
    energyCollar.scale.set(2.05, 2.05, 2.6);
    energyCollar.rotation.y = Math.PI * 0.5;
    energyCollar.position.set(-2.2, 0, 0);
    spinGroup.add(energyCollar);

    // Luminous additive golden-amber comet wake cone trailing along -X
    const wakeMesh = new THREE.Mesh(this.turretBoltWakeGeo, this.turretBoltWakeMat);
    wakeMesh.scale.set(1.35, 1.25, 1.25);
    root.add(wakeMesh);

    return { root, spinGroup, wakeMesh };
  }

  /**
   * Builds the monumental multi-tiered 3D Harvest Nest (Nid de Récolte) matching all 8 views
   * of the reference turnaround sheet, structured into 5 animated construction & idle tiers:
   *  1. foundationGroup     — Earthen carved base plinth, radial stepped ramps & dark arched tunnels
   *  2. podsAndGateGroup    — Hero Front Ant-Mandible Gateway + 4 flanking glowing amber nectar pods
   *  3. drumAndWindowsGroup — Carved sandstone lower drum + 16-arch glowing honey-amber clerestory
   *  4. domeGroup           — Overlapping forged-chitin carapace dome, rear dorsal cascade & 14 spikes
   *  5. crownGroup          — Jagged 6-pronged royal crown chimney + glowing amber hearth core
   */
  private buildHarvestNestHierarchy(
    root: THREE.Group,
    teamMat: THREE.MeshStandardMaterial,
    castShadow: boolean
  ): {
    harvestNest: HarvestNestRigParts;
    pulseCore: THREE.Object3D;
  } {
    // Rotate body slightly (~22°) so the RTS camera (+Z -> -Z) gets the heroic Front-3/4 view,
    // and scale to 1.24x so the fortress dome commands imposing architectural presence beside the Queen.
    const bodyGroup = new THREE.Group();
    bodyGroup.rotation.y = 0.36;
    bodyGroup.scale.setScalar(1.24);
    root.add(bodyGroup);

    // Per-rig cloned materials (share GPU CanvasTextures while allowing independent variant theming & glow)
    const armorMat = this.harvesterArmorMat.clone();
    const clayMat = this.harvesterClayMat.clone();
    const windowMat = this.harvesterWindowBaseMat.clone();
    const podMat = this.harvesterNectarBaseMat.clone();
    const hearthMat = new THREE.MeshStandardMaterial({
      color: 0xffe89e,
      emissive: 0xffa61a,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.1,
    });

    // Dedicated per-rig materials for Passive Siphon & Stealth Worker visual FX
    const siphonConduitMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 1.15,
      roughness: 0.24,
      metalness: 0.16,
    });
    const siphonSurgeMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const siphonHaloMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const stealthVeilMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const stealthShimmerMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mutationRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    // --- STAGE 1: FOUNDATION, RADIAL STEPPED RAMPS & ARCHED TUNNEL PORTALS ---
    const foundationGroup = new THREE.Group();
    bodyGroup.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(24.5, 4.6, 24.5);
    plinth.position.y = 2.3;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const plinthTrim = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
    plinthTrim.scale.set(22.2, 22.2, 7.5);
    plinthTrim.rotation.x = Math.PI * 0.5;
    plinthTrim.position.y = 4.6;
    foundationGroup.add(plinthTrim);

    // Radial arched tunnel portals + stepped clay entry ramps (Front 0°, ±54°, ±102°, Rear 180°)
    const portalSpecs = [
      { angle: 0, width: 1.15, depth: 1.12, isHero: true },
      { angle: 0.94, width: 0.82, depth: 0.88, isHero: false },
      { angle: -0.94, width: 0.82, depth: 0.88, isHero: false },
      { angle: 1.78, width: 0.78, depth: 0.84, isHero: false },
      { angle: -1.78, width: 0.78, depth: 0.84, isHero: false },
      { angle: Math.PI, width: 0.90, depth: 0.92, isHero: false },
    ];

    for (const p of portalSpecs) {
      const portalGrp = new THREE.Group();
      portalGrp.rotation.y = p.angle;

      // Arched dark tunnel cavity
      const cavity = new THREE.Mesh(this.cylGeo, this.harvesterDarkCavityMat);
      cavity.scale.set(4.0 * p.width, 6.2 * p.width, 4.2 * p.depth);
      cavity.rotation.x = Math.PI * 0.5;
      cavity.position.set(0, 3.2 * p.width, 19.6);
      portalGrp.add(cavity);

      // Curved forged-chitin tunnel roof hood
      const hood = new THREE.Mesh(this.harvesterArchGeo, armorMat);
      hood.scale.set(4.8 * p.width, 5.2 * p.width, 5.8 * p.depth);
      hood.position.set(0, 2.2 * p.width, 20.5);
      hood.castShadow = castShadow;
      portalGrp.add(hood);

      // Carved earthen cheek walls framing portal
      for (const side of [-1, 1]) {
        const jamb = new THREE.Mesh(this.boxGeo, clayMat);
        jamb.scale.set(2.1 * p.width, 4.6 * p.width, 5.8 * p.depth);
        jamb.position.set(side * 4.6 * p.width, 2.3 * p.width, 20.4);
        portalGrp.add(jamb);
      }

      // Stepped entry ramp leading out onto cavern floor
      for (let step = 0; step < 3; step++) {
        const stepMesh = new THREE.Mesh(this.boxGeo, clayMat);
        stepMesh.scale.set((6.2 + step * 0.8) * p.width, 1.0, 2.2);
        stepMesh.position.set(0, 1.6 - step * 0.55, 22.8 + step * 1.9);
        stepMesh.receiveShadow = true;
        portalGrp.add(stepMesh);
      }

      // Secondary portal dorsal ridge spike
      if (!p.isHero) {
        const pSpike = new THREE.Mesh(this.spikeGeo, armorMat);
        pSpike.scale.set(2.0, 4.2, 2.0);
        pSpike.position.set(0, 7.6 * p.width, 20.8);
        pSpike.rotation.x = 0.25;
        portalGrp.add(pSpike);
      }

      foundationGroup.add(portalGrp);
    }

    // --- STAGE 2: HERO FRONT ANT-MANDIBLE GATEWAY & 4 GLOWING AMBER NECTAR PODS ---
    const podsAndGateGroup = new THREE.Group();
    bodyGroup.add(podsAndGateGroup);

    // Hero Front Ant-Head Carapace Gateway (at +Z), boldly projected for instant 3/4 RTS readability
    const frontGateGroup = new THREE.Group();
    frontGateGroup.position.set(0, 0, 20.0);
    frontGateGroup.scale.setScalar(1.14);
    podsAndGateGroup.add(frontGateGroup);

    // Armored ant-head brow shield overhanging main tunnel
    const browShield = new THREE.Mesh(this.sphereGeo, armorMat);
    browShield.scale.set(6.8, 4.2, 5.8);
    browShield.position.set(0, 8.6, 2.4);
    browShield.castShadow = castShadow;
    frontGateGroup.add(browShield);

    // Bronze-trimmed brow ridge & glowing sentinel eyes on the gate hood
    const browTrim = new THREE.Mesh(this.harvesterArchGeo, this.harvesterBronzeTrimMat);
    browTrim.scale.set(5.4, 4.2, 3.6);
    browTrim.position.set(0, 4.6, 5.2);
    frontGateGroup.add(browTrim);

    for (const side of [-1, 1]) {
      const gateEye = new THREE.Mesh(this.sphereGeo, hearthMat);
      gateEye.scale.set(1.1, 0.75, 0.9);
      gateEye.position.set(side * 3.1, 8.5, 6.8);
      frontGateGroup.add(gateEye);
    }

    // 3 fierce brow spikes crowning the ant-head gateway
    for (let i = -1; i <= 1; i++) {
      const bSpike = new THREE.Mesh(this.spikeGeo, armorMat);
      bSpike.scale.set(i === 0 ? 2.4 : 1.8, i === 0 ? 5.6 : 4.2, i === 0 ? 2.4 : 1.8);
      bSpike.position.set(i * 3.6, 11.4 + (i === 0 ? 1.0 : 0), 3.2);
      bSpike.rotation.x = 0.32;
      bSpike.rotation.z = -i * 0.28;
      frontGateGroup.add(bSpike);
    }

    // Twin curved articulated mandible/leg buttresses framing the main gate (animated in idle & variants!)
    const buildMandibleSide = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 3.6, 0.8, 1.4);

      // Outer sweeping chitin leg-buttress planted onto cavern floor
      const buttress = new THREE.Mesh(this.harvesterButtressGeo, armorMat);
      buttress.scale.set(side, 1, 1);
      buttress.castShadow = castShadow;
      pivot.add(buttress);

      // Secondary inner curved mandible pincer framing doorway arch
      const pincer = new THREE.Mesh(this.spikeGeo, this.harvesterBronzeTrimMat);
      pincer.scale.set(1.6, 5.6, 1.6);
      pincer.position.set(side * 1.4, 5.2, 5.1);
      pincer.rotation.z = side * 0.55;
      pincer.rotation.x = 0.22;
      pivot.add(pincer);

      // Planted claw foot at bottom of buttress
      const claw = new THREE.Mesh(this.spikeGeo, this.harvesterBronzeTrimMat);
      claw.scale.set(1.4, 3.6, 1.4);
      claw.position.set(side * 5.3, 0.9, 6.2);
      claw.rotation.x = 1.1;
      claw.rotation.z = -side * 0.3;
      pivot.add(claw);

      frontGateGroup.add(pivot);
      return pivot;
    };

    const leftMandiblePivot = buildMandibleSide(-1);
    const rightMandiblePivot = buildMandibleSide(1);

    // VARIANT 1 (SIPHON) FRONT GATE ATTACHMENT: Organic pumping bio-cocoon sealing the doorway
    const siphonCocoonGroup = new THREE.Group();
    siphonCocoonGroup.position.set(0, 3.6, 2.7);
    siphonCocoonGroup.visible = false;
    frontGateGroup.add(siphonCocoonGroup);

    const cocoonSac = new THREE.Mesh(this.sphereGeo, podMat);
    cocoonSac.scale.set(3.9, 4.3, 3.1);
    cocoonSac.castShadow = castShadow;
    siphonCocoonGroup.add(cocoonSac);

    // 3 diagonal dark chitin sealing ribs clasping the pumping bio-cocoon
    for (let r = -1; r <= 1; r++) {
      const sealRib = new THREE.Mesh(this.cylGeo, armorMat);
      sealRib.scale.set(0.68, 7.6, 0.68);
      sealRib.position.set(r * 1.55, 0.1, 2.35 - Math.abs(r) * 0.45);
      sealRib.rotation.z = -r * 0.22;
      sealRib.rotation.x = 0.16;
      siphonCocoonGroup.add(sealRib);
    }

    // VARIANT 2 (STEALTH) FRONT GATE ATTACHMENT: Camouflaged shadow-hatch cowl + ghostly cyan tunnel mist veil
    const stealthGateGroup = new THREE.Group();
    stealthGateGroup.visible = false;
    frontGateGroup.add(stealthGateGroup);

    const stealthHatchCowl = new THREE.Group();
    stealthHatchCowl.position.set(0, 5.2, 4.4);
    stealthGateGroup.add(stealthHatchCowl);

    // Sleek angled shadow visor overhanging & camouflaging the tunnel entrance
    const hatchVisor = new THREE.Mesh(this.harvesterArchGeo, armorMat);
    hatchVisor.scale.set(5.8, 3.6, 5.2);
    hatchVisor.rotation.x = 0.42;
    hatchVisor.castShadow = castShadow;
    stealthHatchCowl.add(hatchVisor);

    const hatchSlit = new THREE.Mesh(this.boxGeo, hearthMat);
    hatchSlit.scale.set(6.2, 0.42, 0.9);
    hatchSlit.position.set(0, 1.35, 1.85);
    stealthHatchCowl.add(hatchSlit);

    for (const side of [-1, 1]) {
      const cowlBlade = new THREE.Mesh(this.spikeGeo, armorMat);
      cowlBlade.scale.set(1.1, 4.6, 2.2);
      cowlBlade.position.set(side * 4.4, 1.4, 0.8);
      cowlBlade.rotation.z = -side * 0.88;
      cowlBlade.rotation.x = -0.35;
      stealthHatchCowl.add(cowlBlade);
    }

    // Ghostly translucent cyan mist veil & shadow cloak ring hugging the stealth gateway & base
    const stealthGroundVeil = new THREE.Group();
    stealthGroundVeil.position.set(0, 1.05, 5.4);
    stealthGateGroup.add(stealthGroundVeil);

    const veilRing = new THREE.Mesh(this.ringGeo, stealthVeilMat);
    veilRing.scale.set(8.2, 6.8, 3.0);
    veilRing.rotation.x = Math.PI * 0.5;
    stealthGroundVeil.add(veilRing);

    const veilCurtain = new THREE.Mesh(this.sphereGeo, stealthVeilMat);
    veilCurtain.scale.set(5.4, 3.4, 2.4);
    veilCurtain.position.set(0, 2.1, -1.2);
    stealthGroundVeil.add(veilCurtain);

    // Outer perimeter ghostly cyan stealth cloak ring around the entire plinth
    const cloakHalo = new THREE.Mesh(this.ringGeo, stealthVeilMat);
    cloakHalo.scale.set(24.5, 24.5, 3.2);
    cloakHalo.rotation.x = Math.PI * 0.5;
    cloakHalo.position.set(0, 1.4, -17.5);
    stealthGateGroup.add(cloakHalo);

    // 4 Flanking Bioluminescent Golden-Amber Nectar-Sac Pod Silos
    // Rear-left & rear-right (±132°, taller) + outer-left & outer-right (±78°, flanking sides)
    const podSpecs = [
      { angle: 2.30, dist: 20.6, scale: 1.18, isRear: true },  // Rear-right tall pod
      { angle: -2.30, dist: 20.6, scale: 1.18, isRear: true }, // Rear-left tall pod
      { angle: 1.36, dist: 21.6, scale: 1.02, isRear: false }, // Outer-right flank pod
      { angle: -1.36, dist: 21.6, scale: 1.02, isRear: false }, // Outer-left flank pod
    ];

    const podMeshesList: THREE.Object3D[] = [];
    for (const ps of podSpecs) {
      const siloGrp = new THREE.Group();
      const px = Math.sin(ps.angle) * ps.dist;
      const pz = Math.cos(ps.angle) * ps.dist;
      siloGrp.position.set(px, 0, pz);
      siloGrp.rotation.y = ps.angle;

      // Earthen-chitin pedestal foot
      const foot = new THREE.Mesh(this.cylGeo, clayMat);
      foot.scale.set(5.4 * ps.scale, 3.8 * ps.scale, 5.4 * ps.scale);
      foot.position.y = 1.9 * ps.scale;
      siloGrp.add(foot);

      // Glowing translucent honeycomb resin-sac pod (pulsed individually!)
      const amberPod = new THREE.Mesh(this.sphereGeo, podMat);
      amberPod.scale.set(5.0 * ps.scale, 7.2 * ps.scale, 5.0 * ps.scale);
      amberPod.position.y = 8.6 * ps.scale;
      amberPod.castShadow = castShadow;
      siloGrp.add(amberPod);
      podMeshesList.push(amberPod);

      // Armored dark forged-chitin cap crowning the nectar pod
      const podCap = new THREE.Mesh(this.domeMoundGeo, armorMat);
      podCap.scale.set(5.1 * ps.scale, 4.8 * ps.scale, 5.1 * ps.scale);
      podCap.position.y = 11.4 * ps.scale;
      podCap.castShadow = castShadow;
      siloGrp.add(podCap);

      // 3 curved dark chitin rib-claws caging the glowing sac
      for (let r = 0; r < 3; r++) {
        const ra = (r / 3) * Math.PI * 2 + 0.3;
        const rib = new THREE.Mesh(this.cylGeo, armorMat);
        rib.scale.set(0.95 * ps.scale, 11.2 * ps.scale, 0.95 * ps.scale);
        rib.position.set(
          Math.sin(ra) * 4.55 * ps.scale,
          7.6 * ps.scale,
          Math.cos(ra) * 4.55 * ps.scale
        );
        rib.rotation.z = -Math.sin(ra) * 0.14;
        rib.rotation.x = Math.cos(ra) * 0.14;
        siloGrp.add(rib);
      }

      // Sharp chitin spike on top of pod cap
      const podSpike = new THREE.Mesh(this.spikeGeo, armorMat);
      podSpike.scale.set(1.8 * ps.scale, 4.6 * ps.scale, 1.8 * ps.scale);
      podSpike.position.y = 17.6 * ps.scale;
      siloGrp.add(podSpike);

      podsAndGateGroup.add(siloGrp);
    }

    // --- STAGE 3: CARVED LOWER CLAY DRUM & GLOWING ARCHED CLERESTORY WINDOWS ---
    const drumAndWindowsGroup = new THREE.Group();
    bodyGroup.add(drumAndWindowsGroup);

    // Carved lower clay/sandstone drum
    const lowerDrum = new THREE.Mesh(this.cylGeo, clayMat);
    lowerDrum.scale.set(18.2, 10.6, 18.2);
    lowerDrum.position.y = 9.4;
    lowerDrum.castShadow = castShadow;
    lowerDrum.receiveShadow = true;
    drumAndWindowsGroup.add(lowerDrum);

    // Carved eave balcony ring separating lower drum from glowing clerestory windows
    const eaveRing = new THREE.Mesh(this.ringGeo, clayMat);
    eaveRing.scale.set(18.6, 18.6, 7.2);
    eaveRing.rotation.x = Math.PI * 0.5;
    eaveRing.position.y = 14.4;
    drumAndWindowsGroup.add(eaveRing);

    // Continuous 16-arch glowing clerestory window drum!
    const clerestory = new THREE.Mesh(this.harvesterClerestoryGeo, windowMat);
    clerestory.position.y = 18.2;
    drumAndWindowsGroup.add(clerestory);

    // Warm interior hearth core inside the upper drum
    const innerHearthDisk = new THREE.Mesh(this.cylGeo, hearthMat);
    innerHearthDisk.scale.set(13.6, 1.4, 13.6);
    innerHearthDisk.position.y = 15.6;
    drumAndWindowsGroup.add(innerHearthDisk);

    const innerHearthDome = new THREE.Mesh(this.sphereGeo, podMat);
    innerHearthDome.scale.set(9.2, 4.2, 9.2);
    innerHearthDome.position.y = 16.4;
    drumAndWindowsGroup.add(innerHearthDome);

    // Subtle team-colored collar band tucked cleanly along the upper clerestory cornice
    const teamCollar = new THREE.Mesh(this.ringGeo, teamMat);
    teamCollar.scale.set(15.8, 15.8, 4.8);
    teamCollar.rotation.x = Math.PI * 0.5;
    teamCollar.position.y = 21.8;
    drumAndWindowsGroup.add(teamCollar);

    // --- STAGE 4: SEGMENTED FORGED-CHITIN CARAPACE DOME, REAR CASCADE & 14 SPIKES ---
    // Pivoted at Y = 19.5 so subtle hive-breathing, pumping & stealth crouch look natural!
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 19.5;
    bodyGroup.add(domeGroup);

    // Primary forged-slate segmented carapace dome
    const mainDome = new THREE.Mesh(this.harvesterDomeGeo, armorMat);
    mainDome.scale.set(17.8, 14.2, 17.8);
    mainDome.position.y = 0.2;
    mainDome.castShadow = castShadow;
    mainDome.receiveShadow = true;
    domeGroup.add(mainDome);

    // Bronze trim ring framing the scalloped carapace eaves
    const domeRim = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
    domeRim.scale.set(17.2, 17.2, 5.2);
    domeRim.rotation.x = Math.PI * 0.5;
    domeRim.position.y = 1.0;
    domeGroup.add(domeRim);

    // 6 scalloped overhanging chitin armor plates ringing the lower dome rim
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const plate = new THREE.Mesh(this.sphereGeo, armorMat);
      plate.scale.set(6.8, 4.2, 5.2);
      plate.position.set(Math.sin(a) * 14.2, 2.2, Math.cos(a) * 14.2);
      plate.rotation.y = a;
      plate.rotation.x = 0.28;
      plate.castShadow = castShadow;
      domeGroup.add(plate);
    }

    // Rear cascading beetle-shell dorsal armor plates stepping down the -Z back slope
    const rearCascade = [
      { y: 5.5, z: -13.2, sx: 11.4, sy: 4.8, sz: 6.4, pitch: -0.45 },
      { y: 0.6, z: -16.8, sx: 10.6, sy: 4.6, sz: 6.2, pitch: -0.58 },
      { y: -4.8, z: -19.2, sx: 9.2, sy: 4.2, sz: 5.6, pitch: -0.68 },
    ];
    for (const rc of rearCascade) {
      const backPlate = new THREE.Mesh(this.sphereGeo, armorMat);
      backPlate.scale.set(rc.sx, rc.sy, rc.sz);
      backPlate.position.set(0, rc.y, rc.z);
      backPlate.rotation.x = rc.pitch;
      backPlate.castShadow = castShadow;
      domeGroup.add(backPlate);

      // Dorsal spine stud on each rear cascade plate
      const stud = new THREE.Mesh(this.spikeGeo, this.harvesterBronzeTrimMat);
      stud.scale.set(1.6, 3.6, 1.6);
      stud.position.set(0, rc.y + 2.8, rc.z - 2.6);
      stud.rotation.x = -0.55;
      domeGroup.add(stud);
    }

    // 2 Rings of Conical Chitin Spikes jutting out radially across the armored dome
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const spike = new THREE.Mesh(this.spikeGeo, armorMat);
      spike.scale.set(2.65, 6.8, 2.65);
      spike.position.set(Math.sin(a) * 15.8, 5.0, Math.cos(a) * 15.8);
      spike.rotation.z = -Math.sin(a) * 0.72;
      spike.rotation.x = Math.cos(a) * 0.72;
      spike.castShadow = castShadow;
      domeGroup.add(spike);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const spike = new THREE.Mesh(this.spikeGeo, armorMat);
      spike.scale.set(2.35, 6.0, 2.35);
      spike.position.set(Math.sin(a) * 10.9, 10.8, Math.cos(a) * 10.9);
      spike.rotation.z = -Math.sin(a) * 0.48;
      spike.rotation.x = Math.cos(a) * 0.48;
      spike.castShadow = castShadow;
      domeGroup.add(spike);
    }

    // VARIANT 2 (STEALTH) DOME ATTACHMENTS: 6 swept-back obsidian stealth wing-fins with cyan vein ridges + 2 dorsal shadow fins
    const stealthDomeGroup = new THREE.Group();
    stealthDomeGroup.visible = false;
    domeGroup.add(stealthDomeGroup);

    // Glowing cyan stealth crown-collar halo tucked around upper dome ridge
    const stealthRidgeRing = new THREE.Mesh(this.ringGeo, hearthMat);
    stealthRidgeRing.scale.set(11.6, 11.6, 1.8);
    stealthRidgeRing.rotation.x = Math.PI * 0.5;
    stealthRidgeRing.position.y = 10.2;
    stealthDomeGroup.add(stealthRidgeRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.y = a;

      // Bold swept aerodynamic obsidian stealth fin breaking outside the dome rim silhouette
      const blade = new THREE.Mesh(this.spikeGeo, armorMat);
      blade.scale.set(1.9, 15.2, 5.4);
      blade.position.set(0, 4.4, 20.4);
      blade.rotation.x = 1.24;
      blade.castShadow = castShadow;
      bladeWrap.add(blade);

      // Crisp luminous cyan edge-vein running along the top spine of each swept stealth fin
      const edgeAccent = new THREE.Mesh(this.boxGeo, hearthMat);
      edgeAccent.scale.set(0.68, 0.58, 10.8);
      edgeAccent.position.set(0, 5.8, 18.6);
      edgeAccent.rotation.x = 0.24;
      bladeWrap.add(edgeAccent);

      stealthDomeGroup.add(bladeWrap);
    }

    // Twin aerodynamic dorsal shadow fins flanking the rear spine with glowing cyan leading edges
    for (const side of [-1, 1]) {
      const dorsalFin = new THREE.Mesh(this.spikeGeo, armorMat);
      dorsalFin.scale.set(1.65, 16.5, 5.6);
      dorsalFin.position.set(side * 6.4, 9.8, -12.0);
      dorsalFin.rotation.x = -0.96;
      dorsalFin.rotation.z = -side * 0.28;
      dorsalFin.castShadow = castShadow;
      stealthDomeGroup.add(dorsalFin);

      const finVein = new THREE.Mesh(this.boxGeo, hearthMat);
      finVein.scale.set(0.58, 0.58, 11.2);
      finVein.position.set(side * 6.2, 10.8, -11.4);
      finVein.rotation.x = -0.52;
      stealthDomeGroup.add(finVein);
    }

    // --- STAGE 5: JAGGED 6-PRONGED ROYAL CROWN CHIMNEY & GLOWING HEARTH ---
    const crownGroup = new THREE.Group();
    crownGroup.position.y = 33.4;
    bodyGroup.add(crownGroup);

    // Tapered hollow chimney neck
    const chimneyNeck = new THREE.Mesh(this.cylGeo, armorMat);
    chimneyNeck.scale.set(6.7, 5.8, 6.7);
    chimneyNeck.position.y = 1.7;
    chimneyNeck.castShadow = castShadow;
    crownGroup.add(chimneyNeck);

    // Chimney rim collar
    const chimneyRim = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
    chimneyRim.scale.set(5.6, 5.6, 4.4);
    chimneyRim.rotation.x = Math.PI * 0.5;
    chimneyRim.position.y = 4.4;
    crownGroup.add(chimneyRim);

    // 6 jagged royal horn-prongs ringing the crown chimney
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const isTall = i % 2 === 0;
      const prong = new THREE.Mesh(this.spikeGeo, armorMat);
      prong.scale.set(isTall ? 2.4 : 1.9, isTall ? 7.8 : 5.6, isTall ? 2.4 : 1.9);
      prong.position.set(Math.sin(a) * 5.2, isTall ? 6.5 : 5.4, Math.cos(a) * 5.2);
      prong.rotation.z = -Math.sin(a) * 0.22;
      prong.rotation.x = Math.cos(a) * 0.22;
      prong.castShadow = castShadow;
      crownGroup.add(prong);
    }

    // Glowing inner hearth core inside the chimney crater
    const hearthCore = new THREE.Mesh(this.sphereGeo, hearthMat);
    hearthCore.scale.set(4.1, 2.4, 4.1);
    hearthCore.position.y = 3.8;
    crownGroup.add(hearthCore);

    // VARIANT 1 (SIPHON) CROWN ATTACHMENT: Tall Bio-Extractor Siphon Spire, Surge Ring & Apex Spore Halo
    const siphonChimneyGroup = new THREE.Group();
    siphonChimneyGroup.position.y = 3.6;
    siphonChimneyGroup.visible = false;
    crownGroup.add(siphonChimneyGroup);

    // Central luminous emerald-gold siphon column rising from the crown hearth
    const siphonColumn = new THREE.Mesh(this.cylGeo, siphonConduitMat);
    siphonColumn.scale.set(3.2, 18.5, 3.2);
    siphonColumn.position.y = 9.2;
    siphonColumn.castShadow = castShadow;
    siphonChimneyGroup.add(siphonColumn);

    // Bulbous glowing bio-extractor chamber near the apex of the siphon
    const siphonBulb = new THREE.Mesh(this.sphereGeo, hearthMat);
    siphonBulb.scale.set(4.4, 3.5, 4.4);
    siphonBulb.position.y = 16.5;
    siphonChimneyGroup.add(siphonBulb);

    // Flared apex siphon emitter collar
    const siphonNozzle = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
    siphonNozzle.scale.set(4.6, 4.6, 3.8);
    siphonNozzle.rotation.x = Math.PI * 0.5;
    siphonNozzle.position.y = 19.2;
    siphonChimneyGroup.add(siphonNozzle);

    // 3 compression collar rings stepping up the siphon spire
    for (const ry of [4.6, 9.6, 14.0]) {
      const collar = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
      collar.scale.set(3.8, 3.8, 2.6);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.y = ry;
      siphonChimneyGroup.add(collar);
    }

    // 4 curved dark chitin structural ribs clasping the bio-extractor spire
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const rib = new THREE.Mesh(this.spikeGeo, armorMat);
      rib.scale.set(1.35, 19.8, 1.35);
      rib.position.set(Math.sin(a) * 3.7, 10.0, Math.cos(a) * 3.7);
      rib.rotation.z = Math.sin(a) * 0.08;
      rib.rotation.x = -Math.cos(a) * 0.08;
      rib.castShadow = castShadow;
      siphonChimneyGroup.add(rib);
    }

    // Rising energy surge ring traveling up the siphon chimney on each 4s harvest cycle
    const siphonSurgeRing = new THREE.Mesh(this.ringGeo, siphonSurgeMat);
    siphonSurgeRing.scale.set(5.0, 5.0, 3.4);
    siphonSurgeRing.rotation.x = Math.PI * 0.5;
    siphonSurgeRing.position.y = 2.0;
    siphonSurgeRing.visible = false;
    siphonChimneyGroup.add(siphonSurgeRing);

    // Expanding apex spore halo blooming at the top of the siphon every 4s
    const siphonSporeHalo = new THREE.Group();
    siphonSporeHalo.position.y = 19.8;
    siphonSporeHalo.visible = false;
    siphonChimneyGroup.add(siphonSporeHalo);

    const haloOuter = new THREE.Mesh(this.ringGeo, siphonHaloMat);
    haloOuter.scale.set(7.2, 7.2, 2.6);
    haloOuter.rotation.x = Math.PI * 0.5;
    siphonSporeHalo.add(haloOuter);

    const haloCore = new THREE.Mesh(this.sphereGeo, siphonHaloMat);
    haloCore.scale.set(3.2, 2.2, 3.2);
    siphonSporeHalo.add(haloCore);

    // VARIANT 1 (SIPHON) BODY ATTACHMENT: 4 Arching Luminous Pod-to-Crown Bio-Conduits + Ground Root Tendrils
    const siphonConduitsGroup = new THREE.Group();
    siphonConduitsGroup.visible = false;
    bodyGroup.add(siphonConduitsGroup);

    for (const ps of podSpecs) {
      const tubeWrap = new THREE.Group();
      tubeWrap.rotation.y = ps.angle;

      const tubeMesh = new THREE.Mesh(
        ps.isRear ? this.harvesterSiphonTubeRearGeo : this.harvesterSiphonTubeFlankGeo,
        siphonConduitMat
      );
      tubeMesh.castShadow = castShadow;
      tubeWrap.add(tubeMesh);

      // Bronze coupling collar at pod exit and at crown entry
      const lowerCoup = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
      lowerCoup.scale.set(2.1, 2.1, 2.4);
      lowerCoup.rotation.x = Math.PI * 0.5;
      lowerCoup.position.set(0, ps.isRear ? 15.6 : 13.8, ps.isRear ? 20.1 : 21.1);
      tubeWrap.add(lowerCoup);

      const upperCoup = new THREE.Mesh(this.ringGeo, this.harvesterBronzeTrimMat);
      upperCoup.scale.set(1.9, 1.9, 2.2);
      upperCoup.rotation.x = Math.PI * 0.25;
      upperCoup.position.set(0, 36.6, 6.4);
      tubeWrap.add(upperCoup);

      siphonConduitsGroup.add(tubeWrap);
    }

    // 6 glowing organic extraction root tendrils gripping the cavern floor around the plinth
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.48;
      const tendril = new THREE.Mesh(this.cylGeo, siphonConduitMat);
      tendril.scale.set(1.05, 8.6, 1.05);
      tendril.position.set(Math.sin(a) * 25.0, 1.35, Math.cos(a) * 25.0);
      tendril.rotation.y = a;
      tendril.rotation.x = Math.PI * 0.43;
      siphonConduitsGroup.add(tendril);
    }

    // VARIANT 2 (STEALTH) CROWN ATTACHMENT: 4 Slender Sensory Scout Antennae with Cyan Sensor Tips
    const stealthCrownGroup = new THREE.Group();
    stealthCrownGroup.position.y = 4.2;
    stealthCrownGroup.visible = false;
    crownGroup.add(stealthCrownGroup);

    const stealthAntennaPivots: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const pivot = new THREE.Group();
      pivot.position.set(Math.sin(a) * 4.8, 0.8, Math.cos(a) * 4.8);
      pivot.rotation.y = a;

      const antenna = new THREE.Mesh(this.harvesterStealthAntennaGeo, armorMat);
      antenna.castShadow = castShadow;
      pivot.add(antenna);

      const sensorTip = new THREE.Mesh(this.sphereGeo, hearthMat);
      sensorTip.scale.setScalar(0.85);
      sensorTip.position.set(0, 7.2, 10.2);
      pivot.add(sensorTip);

      stealthCrownGroup.add(pivot);
      stealthAntennaPivots.push(pivot);
    }

    // VARIANT 2 (STEALTH) SWEEPING CYAN CAMOUFLAGE SHIMMER BAND
    const stealthShimmerMesh = new THREE.Mesh(this.harvesterShimmerBandGeo, stealthShimmerMat);
    stealthShimmerMesh.scale.set(22, 1, 22);
    stealthShimmerMesh.position.y = 10;
    stealthShimmerMesh.visible = false;
    bodyGroup.add(stealthShimmerMesh);

    // --- CONSTRUCTION BIO-WEAVING VFX RINGS (only visible during 5-second build) ---
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const constructRing = new THREE.Mesh(this.ringGeo, constructRingMat);
    constructRing.scale.set(30, 30, 2.0);
    constructRing.rotation.x = Math.PI * 0.5;
    constructRing.position.y = 2.5;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(34, 34, 1);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    // --- SPECIALIZATION MUTATION ENERGY BURST RING (visible during 1.1s morph) ---
    const mutationRing = new THREE.Mesh(this.ringGeo, mutationRingMat);
    mutationRing.scale.set(34, 34, 4.5);
    mutationRing.rotation.x = Math.PI * 0.5;
    mutationRing.position.y = 14;
    mutationRing.visible = false;
    root.add(mutationRing);

    return {
      harvestNest: {
        bodyGroup,
        foundationGroup,
        podsAndGateGroup,
        drumAndWindowsGroup,
        domeGroup,
        crownGroup,
        leftMandiblePivot,
        rightMandiblePivot,
        podMeshes: [
          podMeshesList[0],
          podMeshesList[1],
          podMeshesList[2],
          podMeshesList[3],
        ],
        armorMat,
        clayMat,
        windowMat,
        podMat,
        hearthMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
        siphonChimneyGroup,
        siphonConduitsGroup,
        siphonCocoonGroup,
        siphonSurgeRing,
        siphonSporeHalo,
        siphonConduitMat,
        siphonSurgeMat,
        siphonHaloMat,
        stealthDomeGroup,
        stealthCrownGroup,
        stealthAntennaPivots,
        stealthGateGroup,
        stealthHatchCowl,
        stealthGroundVeil,
        stealthShimmerMesh,
        stealthVeilMat,
        stealthShimmerMat,
        mutationRing,
        mutationRingMat,
      },
      pulseCore: hearthCore,
    };
  }

  /**
   * Creates one of the 6 bespoke 3D Botanical/Fungal Food Resource Plants grounded at Y = 0
   * (Amber Mushrooms, Nectar Flower, Berry Bush, Sweet Bulb, Honeycomb Mound, Violet Fungus).
   */
  public createResourceRig(
    style: AnyFoodResourceStyle = 'amber_mushrooms',
    castShadow: boolean = true,
    seedHash: number = 0
  ): ResourceClusterRig {
    return this.foodPlants.createFoodPlantRig(style, castShadow, seedHash);
  }

  /**
   * Builds the custom sculpted 3D Classic Queen (Reine Classique) matching the 8-view turnaround sheet:
   * - Semi-upright armored obsidian-steel sovereign posture grounded at Y = 0 facing +X
   * - Segmented armored gaster with gold seam collars & 6 warm bioluminescent amber flank orbs
   * - Sculpted breastplate with glowing sternum diamond gem, dorsal crest & twin 3-spiked pauldrons
   * - 2 articulated clawed armored forearms + 4 articulated spiny walking legs touching Y = 0
   * - 5-spire jagged obsidian crown with 3 amber brow gems, compound eyes, curved antennae & mandibles
   * - 4 translucent veined champagne-amber insect wings pivoted for smooth idle & movement flutter
   */
  private buildClassicQueenRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const armorMat = isCloaked
      ? this.getChitinMaterial(0x283244, 0.3, 0.55, 0x0e7490, 0.5)
      : this.queenArmorMat;
    const highlightMat = isCloaked
      ? this.getChitinMaterial(0x3f4e68, 0.24, 0.6, 0x0891b2, 0.5)
      : this.queenArmorHighlightMat;
    const gasterMat = isCloaked
      ? this.getChitinMaterial(0x283244, 0.3, 0.55, 0x0e7490, 0.5)
      : this.queenGasterMat;
    const jointMat = isCloaked
      ? this.getChitinMaterial(0x162230, 0.7, 0.15, 0x0e7490, 0.5)
      : this.queenJointMat;
    const goldMat = this.queenGoldMat;
    const mandibleMat = isCloaked ? jointMat : this.queenMandibleMat;

    // Keep player's classic red-colony Queen true to the golden-amber artwork; tint gems for rival PvP teams
    const teamPalette = TEAM_HEX[team] ?? TEAM_HEX.red;
    const glowMat =
      team === 'red'
        ? this.queenGemMat
        : this.getChitinMaterial(teamPalette.glow, 0.16, 0.18, teamPalette.trim, 1.0);

    // Calibrate grounding contact shadow & selection ring to her regal stance
    shadow.scale.set(40, 40, 1);
    shadow.position.set(-2.5, 0.25, 0);
    selectionRing.scale.setScalar(36);

    // Subtle 1.24x hero scale wrapper inside bodyPivot so she commands the battlefield while staying grounded at Y = 0
    const queenScale = new THREE.Group();
    queenScale.scale.setScalar(1.24);
    bodyPivot.add(queenScale);

    // Helper: builds a smooth capsule segment connecting point A to point B
    const addSegmentBetween = (
      parent: THREE.Object3D,
      a: THREE.Vector3,
      b: THREE.Vector3,
      radius: number,
      mat: THREE.Material,
      shadowCast = false
    ) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) return null;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const seg = new THREE.Mesh(this.legGeo, mat);
      // CapsuleGeometry(0.14, 0.85) has total height = 0.85 + 0.28 = 1.13 along local Y
      seg.scale.set(radius / 0.14, len / 1.13, radius / 0.14);
      seg.position.copy(mid);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      seg.castShadow = shadowCast;
      parent.add(seg);
      return seg;
    };

    // 1. LOWER PELVIS / PETIOLE WAIST HUB
    const pelvis = new THREE.Mesh(this.sphereGeo, armorMat);
    pelvis.scale.set(5.4, 4.0, 4.8);
    pelvis.position.set(-1.5, 11.4, 0);
    pelvis.castShadow = castShadow;
    pelvis.receiveShadow = true;
    queenScale.add(pelvis);

    const petiole = new THREE.Mesh(this.cylGeo, jointMat);
    petiole.scale.set(2.4, 4.2, 2.6);
    petiole.rotation.z = Math.PI * 0.45;
    petiole.position.set(-5.2, 11.4, 0);
    queenScale.add(petiole);

    const waistRing = new THREE.Mesh(this.ringGeo, goldMat);
    waistRing.scale.set(3.2, 3.2, 1.8);
    waistRing.rotation.y = Math.PI * 0.5;
    waistRing.position.set(-4.6, 11.5, 0);
    queenScale.add(waistRing);

    // 2. SEGMENTED ARMORED GASTER (ABDOMEN) WITH GOLD TRIM & BIOLUMINESCENT AMBER FLANK ORBS
    const gasterPivot = new THREE.Group();
    gasterPivot.position.set(-5.4, 11.6, 0);
    queenScale.add(gasterPivot);

    const gasterCore = new THREE.Mesh(this.gasterGeo, gasterMat);
    gasterCore.scale.set(11.4, 7.8, 8.2);
    gasterCore.position.set(-10.8, -0.6, 0);
    gasterCore.rotation.z = 0.14;
    gasterCore.castShadow = castShadow;
    gasterCore.receiveShadow = true;
    gasterPivot.add(gasterCore);

    // Overlapping armored carapace tergite plates + aged-gold rim bands
    const bandSpecs = [
      { x: -5.2, y: 0.0, rx: 5.8, ry: 6.1, rz: 2.3 },
      { x: -9.5, y: -0.5, rx: 7.7, ry: 8.0, rz: 2.6 },
      { x: -13.9, y: -1.1, rx: 7.2, ry: 7.4, rz: 2.5 },
      { x: -17.8, y: -1.8, rx: 5.3, ry: 5.4, rz: 2.1 },
    ];
    for (const b of bandSpecs) {
      const armorBand = new THREE.Mesh(this.ringGeo, highlightMat);
      armorBand.scale.set(b.rx, b.ry, b.rz);
      armorBand.rotation.y = Math.PI * 0.5;
      armorBand.rotation.x = 0.12;
      armorBand.position.set(b.x, b.y, 0);
      gasterPivot.add(armorBand);

      const goldSeam = new THREE.Mesh(this.ringGeo, goldMat);
      goldSeam.scale.set(b.rx * 1.02, b.ry * 1.02, b.rz * 0.48);
      goldSeam.rotation.y = Math.PI * 0.5;
      goldSeam.rotation.x = 0.12;
      goldSeam.position.set(b.x - 0.55, b.y - 0.08, 0);
      gasterPivot.add(goldSeam);
    }

    // Tapered rear gaster armored tail apex
    const tailTip = new THREE.Mesh(this.spikeGeo, highlightMat);
    tailTip.scale.set(3.4, 5.0, 3.4);
    tailTip.rotation.z = Math.PI * 0.5 + 0.18;
    tailTip.position.set(-22.8, -2.7, 0);
    gasterPivot.add(tailTip);

    // 6 warm glowing amber bioluminescent nodules along lateral-lower abdomen flanks
    const orbSpecs = [
      { x: -7.6, y: -1.4, z: 6.3, s: 1.95 },
      { x: -11.8, y: -1.9, z: 7.2, s: 2.3 },
      { x: -16.0, y: -2.2, z: 5.7, s: 1.9 },
    ];
    for (const side of [-1, 1]) {
      for (const orb of orbSpecs) {
        const glowOrb = new THREE.Mesh(this.sphereGeo, glowMat);
        glowOrb.scale.set(orb.s * 1.18, orb.s * 0.92, orb.s * 0.92);
        glowOrb.position.set(orb.x, orb.y, side * orb.z);
        gasterPivot.add(glowOrb);
      }
    }

    // 3. UPPER TORSO PIVOT (pivots at the waist so chest, arms, wings & crowned head rear back and lunge into melee blows)
    const upperTorsoPivot = new THREE.Group();
    upperTorsoPivot.position.set(1.0, 12.6, 0);
    queenScale.add(upperTorsoPivot);

    const lowerWaist = new THREE.Mesh(this.cylGeo, jointMat);
    lowerWaist.scale.set(3.1, 7.6, 3.5);
    lowerWaist.position.set(0.6, 2.4, 0);
    lowerWaist.rotation.z = -0.44;
    lowerWaist.castShadow = castShadow;
    upperTorsoPivot.add(lowerWaist);

    // Sculpted waist gold belt trim
    const beltRing = new THREE.Mesh(this.ringGeo, goldMat);
    beltRing.scale.set(3.4, 3.6, 1.6);
    beltRing.rotation.x = Math.PI * 0.5;
    beltRing.rotation.y = -0.35;
    beltRing.position.set(1.1, 2.8, 0);
    upperTorsoPivot.add(beltRing);

    // Main armored chest / thorax cuirass
    const chest = new THREE.Mesh(this.sphereGeo, armorMat);
    chest.scale.set(5.8, 6.2, 6.0);
    chest.position.set(4.2, 8.0, 0);
    chest.rotation.z = -0.42;
    chest.castShadow = castShadow;
    chest.receiveShadow = true;
    upperTorsoPivot.add(chest);

    // Sculpted twin breastplate armor plates & beveled sternum ridge
    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(this.sphereGeo, highlightMat);
      plate.scale.set(3.1, 2.9, 2.8);
      plate.position.set(7.6, 7.8, side * 2.6);
      plate.castShadow = castShadow;
      upperTorsoPivot.add(plate);
    }

    // Glowing sternum diamond gem + gold bezel
    const chestGem = new THREE.Mesh(this.crystalGeo, glowMat);
    chestGem.scale.set(1.35, 2.2, 1.45);
    chestGem.position.set(9.2, 8.2, 0);
    chestGem.rotation.z = -0.35;
    upperTorsoPivot.add(chestGem);

    const collarTrim = new THREE.Mesh(this.ringGeo, goldMat);
    collarTrim.scale.set(3.9, 4.1, 1.6);
    collarTrim.rotation.x = Math.PI * 0.5;
    collarTrim.rotation.y = -0.36;
    collarTrim.position.set(5.8, 12.2, 0);
    upperTorsoPivot.add(collarTrim);

    // Dorsal back armor plate & sharp spine crest (visible from top & rear)
    const backCarapace = new THREE.Mesh(this.sphereGeo, highlightMat);
    backCarapace.scale.set(5.0, 4.3, 5.4);
    backCarapace.position.set(1.4, 9.4, 0);
    backCarapace.castShadow = castShadow;
    upperTorsoPivot.add(backCarapace);

    const dorsalSpike = new THREE.Mesh(this.spikeGeo, highlightMat);
    dorsalSpike.scale.set(2.5, 5.4, 2.1);
    dorsalSpike.position.set(-0.1, 13.4, 0);
    dorsalSpike.rotation.z = 0.65;
    upperTorsoPivot.add(dorsalSpike);

    const dorsalGem = new THREE.Mesh(this.crystalGeo, goldMat);
    dorsalGem.scale.set(1.2, 1.7, 1.2);
    dorsalGem.position.set(0.5, 11.2, 0);
    upperTorsoPivot.add(dorsalGem);

    // 4. SPIKED ARMORED PAULDRONS (SHOULDERS)
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Group();
      pauldron.position.set(4.6, 10.8, side * 6.4);
      upperTorsoPivot.add(pauldron);

      const dome = new THREE.Mesh(this.sphereGeo, highlightMat);
      dome.scale.set(4.1, 2.9, 4.0);
      dome.castShadow = castShadow;
      pauldron.add(dome);

      const trim = new THREE.Mesh(this.ringGeo, goldMat);
      trim.scale.set(3.7, 3.7, 1.2);
      trim.rotation.x = Math.PI * 0.5;
      trim.position.set(0, -0.8, side * 0.3);
      pauldron.add(trim);

      // 3 signature outward-swept obsidian shoulder spikes
      const sp1 = new THREE.Mesh(this.spikeGeo, highlightMat);
      sp1.scale.set(2.0, 5.0, 2.0);
      sp1.position.set(0.4, 1.9, side * 2.7);
      sp1.rotation.x = side * 0.72;
      sp1.rotation.z = -0.18;
      pauldron.add(sp1);

      const sp2 = new THREE.Mesh(this.spikeGeo, armorMat);
      sp2.scale.set(1.6, 3.8, 1.6);
      sp2.position.set(-1.3, 2.2, side * 1.5);
      sp2.rotation.x = side * 0.45;
      sp2.rotation.z = 0.32;
      pauldron.add(sp2);

      const sp3 = new THREE.Mesh(this.spikeGeo, armorMat);
      sp3.scale.set(1.4, 3.2, 1.4);
      sp3.position.set(1.7, 0.9, side * 3.0);
      sp3.rotation.x = side * 1.05;
      pauldron.add(sp3);
    }

    // 5. 2 ARTICULATED CLAWED ARMORED FOREARMS (SHOULDER + ELBOW PIVOTS FOR VISCERAL MELEE SLASHES)
    const buildArm = (side: -1 | 1): { armPivot: THREE.Group; forearmPivot: THREE.Group } => {
      const armPivot = new THREE.Group();
      armPivot.position.set(5.2, 9.4, side * 7.0);

      const pShoulder = new THREE.Vector3(0, 0, 0);
      const pElbow = new THREE.Vector3(3.6, -4.6, side * 2.9);
      const relWrist = new THREE.Vector3(6.2, -2.2, side * 0.8);

      // Upper arm (shoulder -> elbow)
      addSegmentBetween(armPivot, pShoulder, pElbow, 1.65, armorMat, castShadow);

      // Elbow sub-pivot so forearms & 3 razor claws whip fiercely during melee strikes
      const forearmPivot = new THREE.Group();
      forearmPivot.position.copy(pElbow);
      armPivot.add(forearmPivot);

      const elbow = new THREE.Mesh(this.sphereGeo, jointMat);
      elbow.scale.setScalar(1.7);
      forearmPivot.add(elbow);

      const elbowSpur = new THREE.Mesh(this.spikeGeo, highlightMat);
      elbowSpur.scale.set(1.25, 3.2, 1.25);
      elbowSpur.position.set(-0.8, 0.6, side * 1.0);
      elbowSpur.rotation.z = 0.85;
      elbowSpur.rotation.x = side * 0.45;
      forearmPivot.add(elbowSpur);

      // Lower armored vambrace (elbow -> wrist)
      addSegmentBetween(forearmPivot, new THREE.Vector3(0, 0, 0), relWrist, 1.55, highlightMat, castShadow);

      const vambraceSpike = new THREE.Mesh(this.spikeGeo, armorMat);
      vambraceSpike.scale.set(1.05, 2.5, 1.05);
      vambraceSpike.position.set(3.2, -0.8, side * 1.4);
      vambraceSpike.rotation.x = side * 1.1;
      forearmPivot.add(vambraceSpike);

      const clawOffsets = [
        { dx: 3.3, dy: -1.1, dz: -0.95 },
        { dx: 3.8, dy: -1.5, dz: 0.2 },
        { dx: 3.1, dy: -1.8, dz: 1.25 },
      ];
      for (const co of clawOffsets) {
        const clawEnd = new THREE.Vector3(relWrist.x + co.dx, relWrist.y + co.dy, relWrist.z + side * co.dz);
        addSegmentBetween(forearmPivot, relWrist, clawEnd, 0.56, highlightMat, false);
      }

      upperTorsoPivot.add(armPivot);
      return { armPivot, forearmPivot };
    };

    const leftArmRig = buildArm(-1);
    const rightArmRig = buildArm(1);

    // 6. 4 INDIVIDUALLY ARTICULATED SPINY INSECT WALKING LEGS (HIP + KNEE PIVOTS, GROUNDED AT Y = 0)
    const buildWalkingLeg = (
      rootPt: THREE.Vector3,
      kneePt: THREE.Vector3,
      footPt: THREE.Vector3,
      side: -1 | 1
    ): QueenLegRig => {
      const hipPivot = new THREE.Group();
      hipPivot.position.copy(rootPt);
      queenScale.add(hipPivot);

      const relKnee = new THREE.Vector3().subVectors(kneePt, rootPt);
      const relFoot = new THREE.Vector3().subVectors(footPt, kneePt);

      // Coxa hip socket
      const coxa = new THREE.Mesh(this.sphereGeo, armorMat);
      coxa.scale.setScalar(2.1);
      hipPivot.add(coxa);

      // Femur (hip -> high arched knee)
      addSegmentBetween(hipPivot, new THREE.Vector3(0, 0, 0), relKnee, 1.72, armorMat, false);

      // Articulated knee sub-pivot
      const kneePivot = new THREE.Group();
      kneePivot.position.copy(relKnee);
      hipPivot.add(kneePivot);

      const knee = new THREE.Mesh(this.sphereGeo, highlightMat);
      knee.scale.setScalar(1.9);
      kneePivot.add(knee);

      const kneeSpike = new THREE.Mesh(this.spikeGeo, highlightMat);
      kneeSpike.scale.set(1.25, 3.1, 1.25);
      kneeSpike.position.set(0, 1.35, side * 0.6);
      kneeSpike.rotation.x = side * 0.35;
      kneePivot.add(kneeSpike);

      // Tibia (knee -> grounded foot at Y = 0.5) using steel armor tone so striding legs pop cleanly on dark cavern soil
      addSegmentBetween(kneePivot, new THREE.Vector3(0, 0, 0), relFoot, 1.36, armorMat, false);

      // 3 crisp insect tibia spines along the shin
      for (let tFrac = 0.28; tFrac <= 0.72; tFrac += 0.22) {
        const spPos = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, 0, 0), relFoot, tFrac);
        const barb = new THREE.Mesh(this.spikeGeo, highlightMat);
        barb.scale.set(0.75, 2.15, 0.75);
        barb.position.set(spPos.x - 0.5, spPos.y, spPos.z + side * 0.6);
        barb.rotation.z = 0.95;
        barb.rotation.x = side * 0.75;
        kneePivot.add(barb);
      }

      // Subtle aged-gold ankle cuff + steel-highlighted cloven foot gripping ground at Y = 0.35
      const ankleCuff = new THREE.Mesh(this.ringGeo, goldMat);
      ankleCuff.scale.set(1.35, 1.35, 1.1);
      ankleCuff.rotation.x = Math.PI * 0.5;
      ankleCuff.position.set(relFoot.x, relFoot.y + 1.4, relFoot.z);
      kneePivot.add(ankleCuff);

      const footTip = new THREE.Vector3(
        relFoot.x + (rootPt.x >= 0 ? 2.8 : -2.5),
        relFoot.y - 0.15,
        relFoot.z + side * 2.1
      );
      addSegmentBetween(kneePivot, relFoot, footTip, 0.82, highlightMat, false);

      return { hipPivot, kneePivot, side };
    };

    const midLeft = buildWalkingLeg(
      new THREE.Vector3(0.4, 11.8, -4.2),
      new THREE.Vector3(6.2, 15.8, -12.8),
      new THREE.Vector3(9.8, 0.5, -16.8),
      -1
    );
    const midRight = buildWalkingLeg(
      new THREE.Vector3(0.4, 11.8, 4.2),
      new THREE.Vector3(6.2, 15.8, 12.8),
      new THREE.Vector3(9.8, 0.5, 16.8),
      1
    );
    const hindLeft = buildWalkingLeg(
      new THREE.Vector3(-4.2, 11.2, -4.6),
      new THREE.Vector3(-11.0, 16.4, -13.6),
      new THREE.Vector3(-16.0, 0.5, -18.0),
      -1
    );
    const hindRight = buildWalkingLeg(
      new THREE.Vector3(-4.2, 11.2, 4.6),
      new THREE.Vector3(-11.0, 16.4, 13.6),
      new THREE.Vector3(-16.0, 0.5, 18.0),
      1
    );

    // 7. HEAD, COMPOUND EYES, MANDIBLES, CURVED ANTENNAE & 5-SPIRE OBSIDIAN CROWN
    const neck = new THREE.Mesh(this.cylGeo, jointMat);
    neck.scale.set(2.3, 4.0, 2.3);
    neck.position.set(6.5, 13.2, 0);
    neck.rotation.z = -0.3;
    upperTorsoPivot.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(8.2, 15.8, 0);
    headGroup.rotation.z = -0.18;
    upperTorsoPivot.add(headGroup);

    // Sculpted armored cranium
    const cranium = new THREE.Mesh(this.sphereGeo, armorMat);
    cranium.scale.set(4.7, 4.3, 4.5);
    cranium.castShadow = castShadow;
    cranium.receiveShadow = true;
    headGroup.add(cranium);

    // Armored brow plate & tapered lower jaw plate
    const browShield = new THREE.Mesh(this.sphereGeo, highlightMat);
    browShield.scale.set(3.4, 2.0, 4.1);
    browShield.position.set(1.6, 2.1, 0);
    headGroup.add(browShield);

    const snout = new THREE.Mesh(this.sphereGeo, jointMat);
    snout.scale.set(2.9, 2.4, 2.6);
    snout.position.set(2.5, -1.6, 0);
    headGroup.add(snout);

    // Faceted glowing amber-gold compound eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.sphereGeo, glowMat);
      eye.scale.set(1.9, 1.45, 1.15);
      eye.position.set(2.6, 0.4, side * 3.4);
      eye.rotation.y = side * -0.35;
      eye.rotation.z = 0.24;
      headGroup.add(eye);

      // Armored cheek flange framing eye
      const cheek = new THREE.Mesh(this.spikeGeo, highlightMat);
      cheek.scale.set(1.15, 2.7, 0.95);
      cheek.position.set(1.5, -1.2, side * 3.5);
      cheek.rotation.z = -1.1;
      cheek.rotation.x = side * 0.45;
      headGroup.add(cheek);
    }

    // Curved segmented antennae (left & right mirrored)
    for (const side of [-1, 1]) {
      const antenna = new THREE.Mesh(this.queenAntennaGeo, jointMat);
      antenna.position.set(2.6, 2.1, side * 1.4);
      antenna.scale.set(1, 1, side);
      headGroup.add(antenna);

      const antSocket = new THREE.Mesh(this.sphereGeo, goldMat);
      antSocket.scale.setScalar(0.75);
      antSocket.position.set(2.6, 2.1, side * 1.4);
      headGroup.add(antSocket);
    }

    // Reparent animated pincer mandibles inside headGroup so they lunge & bite with her head
    mandibles.position.set(2.6, -2.2, 0);
    headGroup.add(mandibles);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.queenMandibleGeo, mandibleMat);
      jaw.scale.set(1, 1, side);
      mandibles.add(jaw);

      const jawGuard = new THREE.Mesh(this.sphereGeo, highlightMat);
      jawGuard.scale.set(1.15, 1.05, 0.95);
      jawGuard.position.set(0.7, -0.1, side * 1.5);
      mandibles.add(jawGuard);
    }

    // 5-PRONGED JAGGED OBSIDIAN CROWN + 3 GLOWING AMBER BROW GEMS
    const crown = new THREE.Group();
    crown.position.set(0.4, 3.3, 0);
    headGroup.add(crown);

    // Crown brow band
    const diadem = new THREE.Mesh(this.ringGeo, goldMat);
    diadem.scale.set(3.6, 3.7, 1.35);
    diadem.rotation.x = Math.PI * 0.5;
    diadem.position.set(0.2, 0.1, 0);
    crown.add(diadem);

    // 3 glowing amber brow gems (large central diamond + 2 side gems)
    const centerGem = new THREE.Mesh(this.crystalGeo, glowMat);
    centerGem.scale.set(1.3, 2.35, 1.4);
    centerGem.position.set(3.3, 1.3, 0);
    crown.add(centerGem);

    for (const side of [-1, 1]) {
      const sideGem = new THREE.Mesh(this.crystalGeo, glowMat);
      sideGem.scale.set(0.88, 1.5, 0.92);
      sideGem.position.set(2.4, 1.0, side * 2.25);
      crown.add(sideGem);
    }

    // Central tall obsidian crown spire
    const mainSpire = new THREE.Mesh(this.spikeGeo, highlightMat);
    mainSpire.scale.set(2.6, 8.2, 2.25);
    mainSpire.position.set(1.3, 4.7, 0);
    mainSpire.rotation.z = 0.08;
    crown.add(mainSpire);

    // Flanking inner horns & outer sweeping jagged crown blades
    for (const side of [-1, 1]) {
      const innerHorn = new THREE.Mesh(this.spikeGeo, armorMat);
      innerHorn.scale.set(1.95, 6.2, 1.75);
      innerHorn.position.set(0.5, 3.7, side * 2.45);
      innerHorn.rotation.x = side * 0.24;
      innerHorn.rotation.z = 0.16;
      crown.add(innerHorn);

      const outerBlade = new THREE.Mesh(this.spikeGeo, highlightMat);
      outerBlade.scale.set(1.85, 5.8, 1.65);
      outerBlade.position.set(-0.6, 3.1, side * 4.25);
      outerBlade.rotation.x = side * 0.54;
      outerBlade.rotation.z = 0.28;
      crown.add(outerBlade);

      // Small outer secondary barb matching turnaround silhouette
      const outerBarb = new THREE.Mesh(this.spikeGeo, armorMat);
      outerBarb.scale.set(1.1, 3.0, 1.0);
      outerBarb.position.set(-0.9, 2.0, side * 5.4);
      outerBarb.rotation.x = side * 0.88;
      crown.add(outerBarb);
    }

    // 8. 4 TRANSLUCENT VEINED INSECT WINGS (2 LARGE FOREWINGS + 2 LOWER HINDWINGS)
    const buildWingPair = (side: -1 | 1): THREE.Group => {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(1.2, 11.2, side * 2.8);
      upperTorsoPivot.add(wingPivot);

      // Upper Forewing: long translucent veined blade swept back (-X), outward (side * Z) & up (+Y)
      const foreWingGroup = new THREE.Group();
      foreWingGroup.rotation.y = side * 0.56;
      foreWingGroup.rotation.z = -0.32;
      foreWingGroup.rotation.x = side * 0.14;
      wingPivot.add(foreWingGroup);

      const foreBlade = new THREE.Mesh(this.queenWingGeo, this.queenWingMat);
      foreBlade.scale.set(36, 1, side < 0 ? 25 : -25);
      foreBlade.renderOrder = 6;
      foreWingGroup.add(foreBlade);

      // Wing root bronze-chitin costal strut along leading edge
      const foreStrut = new THREE.Mesh(this.antennaGeo, goldMat);
      foreStrut.scale.set(3.4, 13.0, 3.4);
      foreStrut.rotation.z = Math.PI * 0.5;
      foreStrut.position.set(-6.2, 0.2, side * 1.5);
      foreWingGroup.add(foreStrut);

      // Lower Hindwing: slightly shorter translucent blade swept wider & lower
      const hindWingGroup = new THREE.Group();
      hindWingGroup.position.set(-0.6, -1.5, side * 0.4);
      hindWingGroup.rotation.y = side * 0.86;
      hindWingGroup.rotation.z = -0.14;
      hindWingGroup.rotation.x = side * 0.22;
      wingPivot.add(hindWingGroup);

      const hindBlade = new THREE.Mesh(this.queenWingGeo, this.queenWingMat);
      hindBlade.scale.set(26, 1, side < 0 ? 19 : -19);
      hindBlade.renderOrder = 5;
      hindWingGroup.add(hindBlade);

      return wingPivot;
    };

    const leftWingPivot = buildWingPair(-1);
    const rightWingPivot = buildWingPair(1);

    // 9. MELEE CLAW-SLASH CRESCENT ARC VFX (hidden unless mid-melee impact for crisp RTS combat readability)
    const slashGroup = new THREE.Group();
    slashGroup.position.set(10.5, 3.5, 0);
    slashGroup.visible = false;
    upperTorsoPivot.add(slashGroup);

    const slashGeo = this.trackGeo(new THREE.RingGeometry(8.5, 13.8, 16, 1, -Math.PI * 0.42, Math.PI * 0.84));
    const slashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: team === 'red' ? 0xfbbf24 : teamPalette.glow,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const arcA = new THREE.Mesh(slashGeo, slashMat);
    arcA.rotation.x = Math.PI * 0.5;
    arcA.renderOrder = 10;
    slashGroup.add(arcA);

    const arcB = new THREE.Mesh(slashGeo, slashMat);
    arcB.rotation.x = Math.PI * 0.5;
    arcB.visible = false;
    arcB.renderOrder = 10;
    slashGroup.add(arcB);

    // 10. ROYAL BIO-WEAVING CONSTRUCTION VFX (hexagonal bio-ring + resin orb between claws while constructing)
    const buildGroup = new THREE.Group();
    buildGroup.position.set(14.5, 4.2, 0);
    buildGroup.visible = false;
    upperTorsoPivot.add(buildGroup);

    const buildHexGeo = this.trackGeo(new THREE.RingGeometry(4.8, 6.6, 6));
    const buildMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const buildHexRing = new THREE.Mesh(buildHexGeo, buildMat);
    buildHexRing.rotation.y = Math.PI * 0.5;
    buildHexRing.renderOrder = 9;
    buildGroup.add(buildHexRing);

    const buildCoreOrb = new THREE.Mesh(this.crystalGeo, buildMat);
    buildCoreOrb.scale.setScalar(2.4);
    buildCoreOrb.renderOrder = 9;
    buildGroup.add(buildCoreOrb);

    // 11. SOVEREIGN ASCENSION GOLDEN AURA & CROWN HALO VFX (idle fidget #3 "L'Éveil de la Souveraine")
    const auraMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: team === 'red' ? 0xfbbf24 : teamPalette.glow,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );

    const auraGroundGroup = new THREE.Group();
    auraGroundGroup.position.set(0, 1.4, 0);
    auraGroundGroup.visible = false;
    root.add(auraGroundGroup);

    const auraOuterGeo = this.trackGeo(new THREE.RingGeometry(25, 31, 32));
    const auraOuterRing = new THREE.Mesh(auraOuterGeo, auraMat);
    auraOuterRing.rotation.x = -Math.PI * 0.5;
    auraOuterRing.renderOrder = 8;
    auraGroundGroup.add(auraOuterRing);

    const auraSigilGeo = this.trackGeo(new THREE.RingGeometry(15.5, 18.2, 6));
    const auraInnerSigil = new THREE.Mesh(auraSigilGeo, auraMat);
    auraInnerSigil.rotation.x = -Math.PI * 0.5;
    auraInnerSigil.renderOrder = 8;
    auraGroundGroup.add(auraInnerSigil);

    const crownHaloGeo = this.trackGeo(new THREE.RingGeometry(5.6, 8.2, 24));
    const crownHalo = new THREE.Mesh(crownHaloGeo, auraMat);
    crownHalo.position.set(-0.6, 5.2, 0);
    crownHalo.rotation.y = Math.PI * 0.5;
    crownHalo.visible = false;
    crownHalo.renderOrder = 9;
    crown.add(crownHalo);

    // Hidden food carry crystal placeholder (consistent with AnimatedAntRig contract)
    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.scale.setScalar(5.0);
    foodCarryMesh.position.set(15, 24, 0);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      crownOrGlow: crown,
      queenScaleGroup: queenScale,
      upperTorsoPivot,
      headPivot: headGroup,
      leftWingPivot,
      rightWingPivot,
      leftArmPivot: leftArmRig.armPivot,
      rightArmPivot: rightArmRig.armPivot,
      leftForearmPivot: leftArmRig.forearmPivot,
      rightForearmPivot: rightArmRig.forearmPivot,
      gasterPivot,
      queenLegPivots: {
        midLeft,
        midRight,
        hindLeft,
        hindRight,
      },
      meleeSlashArcs: {
        group: slashGroup,
        arcA,
        arcB,
        mat: slashMat,
      },
      buildWeaveVfx: {
        group: buildGroup,
        hexRing: buildHexRing,
        coreOrb: buildCoreOrb,
        mat: buildMat,
      },
      sovereignAuraVfx: {
        groundGroup: auraGroundGroup,
        outerRing: auraOuterRing,
        innerSigil: auraInnerSigil,
        crownHalo,
        mat: auraMat,
      },
      caste: 'queen',
      queenType: 'standard',
      teamColorKey: team,
      isCloaked,
    };
  }

  /**
   * Builds the custom sculpted 3D Resource Worker (Ouvrière de Ressource) matching the 8-view
   * turnaround sheet: dark forged obsidian-steel chitin, 4 spiny articulated walking legs,
   * bioluminescent amber gaster nodes, twin 3-clawed harvesting forearms, and a stitched
   * saddle-brown leather backpack on her back holding overflowing golden food nuggets.
   */
  private buildResourceWorkerRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const armorMat = isCloaked
      ? this.getChitinMaterial(0x1f3649, 0.3, 0.52, 0x0e7490, 0.52)
      : this.queenArmorMat;
    const highlightMat = isCloaked
      ? this.getChitinMaterial(0x385975, 0.24, 0.58, 0x22d3ee, 0.52)
      : this.queenArmorHighlightMat;
    const gasterMat = isCloaked
      ? this.getChitinMaterial(0x1c3448, 0.28, 0.52, 0x0891b2, 0.52)
      : this.queenGasterMat;
    const jointMat = isCloaked
      ? this.getChitinMaterial(0x122636, 0.72, 0.16, 0x0e7490, 0.52)
      : this.queenJointMat;
    const goldMat = isCloaked
      ? this.getChitinMaterial(0x38bdf8, 0.32, 0.6, 0x0891b2, 0.58)
      : this.queenGoldMat;
    const mandibleMat = isCloaked
      ? this.getChitinMaterial(0x2d586e, 0.36, 0.4, 0x0e7490, 0.56)
      : this.queenMandibleMat;
    const leatherMat = isCloaked
      ? this.getChitinMaterial(0x25596b, 0.82, 0.08, 0x0e7490, 0.54)
      : this.workerLeatherMat;
    const strapMat = isCloaked
      ? this.getChitinMaterial(0x164252, 0.78, 0.1, 0x0891b2, 0.56)
      : this.workerStrapMat;
    const eyeMat = isCloaked
      ? this.getChitinMaterial(0x22d3ee, 0.15, 0.3, 0x06b6d4, 0.68)
      : this.workerEyeMat;
    const foodMat = isCloaked
      ? this.getChitinMaterial(0xfbbf24, 0.22, 0.2, 0xd97706, 0.72)
      : this.workerFoodMat;

    const teamPalette = TEAM_HEX[team] ?? TEAM_HEX.red;
    const glowMat = isCloaked
      ? this.getChitinMaterial(0x38bdf8, 0.2, 0.2, 0x06b6d4, 0.65)
      : team === 'red'
        ? this.queenGemMat
        : this.getChitinMaterial(teamPalette.glow, 0.18, 0.18, teamPalette.trim, 1.0);

    // Calibrate grounding shadow & selection ring to her compact agile stature (~68% of Classic Queen)
    shadow.scale.set(24, 24, 1);
    shadow.position.set(-1.8, 0.25, 0);
    selectionRing.scale.setScalar(21);

    const scaleGroup = new THREE.Group();
    scaleGroup.scale.setScalar(0.84);
    bodyPivot.add(scaleGroup);

    // Helper: smooth capsule segment connecting point A -> point B
    const addSegmentBetween = (
      parent: THREE.Object3D,
      a: THREE.Vector3,
      b: THREE.Vector3,
      radius: number,
      mat: THREE.Material,
      shadowCast = false
    ) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) return null;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const seg = new THREE.Mesh(this.legGeo, mat);
      seg.scale.set(radius / 0.14, len / 1.13, radius / 0.14);
      seg.position.copy(mid);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      seg.castShadow = shadowCast;
      parent.add(seg);
      return seg;
    };

    // 1. LOWER PELVIS & WAIST PETIOLE
    const pelvis = new THREE.Mesh(this.sphereGeo, armorMat);
    pelvis.scale.set(4.8, 3.6, 4.3);
    pelvis.position.set(-1.2, 10.8, 0);
    pelvis.castShadow = castShadow;
    pelvis.receiveShadow = true;
    scaleGroup.add(pelvis);

    const petiole = new THREE.Mesh(this.cylGeo, jointMat);
    petiole.scale.set(2.1, 3.8, 2.3);
    petiole.rotation.z = Math.PI * 0.46;
    petiole.position.set(-4.6, 10.8, 0);
    scaleGroup.add(petiole);

    const waistRing = new THREE.Mesh(this.ringGeo, goldMat);
    waistRing.scale.set(2.8, 2.8, 1.5);
    waistRing.rotation.y = Math.PI * 0.5;
    waistRing.position.set(-4.1, 10.9, 0);
    scaleGroup.add(waistRing);

    // 2. GLOSSY SEGMENTED GASTER WITH GLOWING GOLDEN-AMBER LOWER-FLANK BIOLUMINESCENT NODES
    const gasterPivot = new THREE.Group();
    gasterPivot.position.set(-4.9, 10.9, 0);
    scaleGroup.add(gasterPivot);

    const gasterCore = new THREE.Mesh(this.gasterGeo, gasterMat);
    gasterCore.scale.set(10.6, 7.3, 7.6);
    gasterCore.position.set(-9.8, -0.7, 0);
    gasterCore.rotation.z = 0.16;
    gasterCore.castShadow = castShadow;
    gasterCore.receiveShadow = true;
    gasterPivot.add(gasterCore);

    const bandSpecs = [
      { x: -4.8, y: -0.1, rx: 5.3, ry: 5.5, rz: 2.0 },
      { x: -8.6, y: -0.6, rx: 7.1, ry: 7.4, rz: 2.3 },
      { x: -12.6, y: -1.2, rx: 6.6, ry: 6.8, rz: 2.2 },
      { x: -16.2, y: -1.9, rx: 4.8, ry: 4.9, rz: 1.8 },
    ];
    for (const b of bandSpecs) {
      const armorBand = new THREE.Mesh(this.ringGeo, highlightMat);
      armorBand.scale.set(b.rx, b.ry, b.rz);
      armorBand.rotation.y = Math.PI * 0.5;
      armorBand.rotation.x = 0.14;
      armorBand.position.set(b.x, b.y, 0);
      gasterPivot.add(armorBand);

      const bronzeSeam = new THREE.Mesh(this.ringGeo, goldMat);
      bronzeSeam.scale.set(b.rx * 1.015, b.ry * 1.015, b.rz * 0.42);
      bronzeSeam.rotation.y = Math.PI * 0.5;
      bronzeSeam.rotation.x = 0.14;
      bronzeSeam.position.set(b.x - 0.5, b.y - 0.08, 0);
      gasterPivot.add(bronzeSeam);
    }

    const tailTip = new THREE.Mesh(this.spikeGeo, highlightMat);
    tailTip.scale.set(2.8, 4.2, 2.8);
    tailTip.rotation.z = Math.PI * 0.5 + 0.22;
    tailTip.position.set(-20.6, -2.8, 0);
    gasterPivot.add(tailTip);

    // 6 glowing warm golden-amber ventral-lateral abdomen nodes (matching Side, Rear 3/4, Isometric views)
    const orbSpecs = [
      { x: -6.8, y: -2.0, z: 5.5, s: 1.75 },
      { x: -10.7, y: -2.5, z: 6.4, s: 2.05 },
      { x: -14.6, y: -2.7, z: 5.0, s: 1.65 },
    ];
    for (const side of [-1, 1]) {
      for (const orb of orbSpecs) {
        const glowOrb = new THREE.Mesh(this.sphereGeo, glowMat);
        glowOrb.scale.set(orb.s * 1.15, orb.s * 0.9, orb.s * 0.9);
        glowOrb.position.set(orb.x, orb.y, side * orb.z);
        gasterPivot.add(glowOrb);
      }
    }

    // 3. UPPER TORSO PIVOT (crouches into food crystals, bows forward to tip backpack during deposit)
    const upperTorsoPivot = new THREE.Group();
    upperTorsoPivot.position.set(0.9, 12.0, 0);
    scaleGroup.add(upperTorsoPivot);

    const lowerWaist = new THREE.Mesh(this.cylGeo, jointMat);
    lowerWaist.scale.set(2.7, 6.8, 3.1);
    lowerWaist.position.set(0.5, 2.1, 0);
    lowerWaist.rotation.z = -0.4;
    lowerWaist.castShadow = castShadow;
    upperTorsoPivot.add(lowerWaist);

    const beltRing = new THREE.Mesh(this.ringGeo, goldMat);
    beltRing.scale.set(3.0, 3.2, 1.35);
    beltRing.rotation.x = Math.PI * 0.5;
    beltRing.rotation.y = -0.35;
    beltRing.position.set(0.9, 2.5, 0);
    upperTorsoPivot.add(beltRing);

    // Sculpted dark forged-chitin armored chest & bronze-trimmed twin breastplates
    const chest = new THREE.Mesh(this.sphereGeo, armorMat);
    chest.scale.set(5.1, 5.5, 5.3);
    chest.position.set(3.8, 7.2, 0);
    chest.rotation.z = -0.4;
    chest.castShadow = castShadow;
    chest.receiveShadow = true;
    upperTorsoPivot.add(chest);

    for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(this.sphereGeo, highlightMat);
      plate.scale.set(2.75, 2.55, 2.45);
      plate.position.set(6.8, 7.0, side * 2.3);
      plate.castShadow = castShadow;
      upperTorsoPivot.add(plate);

      const plateTrim = new THREE.Mesh(this.ringGeo, goldMat);
      plateTrim.scale.set(2.35, 2.35, 0.72);
      plateTrim.rotation.y = Math.PI * 0.5 - side * 0.25;
      plateTrim.position.set(7.2, 6.8, side * 2.3);
      upperTorsoPivot.add(plateTrim);
    }

    // Subtle bronze collar trim & sternum clasp
    const collarTrim = new THREE.Mesh(this.ringGeo, goldMat);
    collarTrim.scale.set(3.4, 3.6, 1.25);
    collarTrim.rotation.x = Math.PI * 0.5;
    collarTrim.rotation.y = -0.35;
    collarTrim.position.set(5.2, 11.0, 0);
    upperTorsoPivot.add(collarTrim);

    const sternumClasp = new THREE.Mesh(this.crystalGeo, goldMat);
    sternumClasp.scale.set(1.0, 1.4, 1.0);
    sternumClasp.position.set(8.2, 7.3, 0);
    upperTorsoPivot.add(sternumClasp);

    // 4. SPIKED ARMORED SHOULDER PAULDRONS (matching Front, Side, and Isometric views)
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Group();
      pauldron.position.set(4.1, 9.8, side * 5.8);
      upperTorsoPivot.add(pauldron);

      const dome = new THREE.Mesh(this.sphereGeo, highlightMat);
      dome.scale.set(3.6, 2.6, 3.6);
      dome.castShadow = castShadow;
      pauldron.add(dome);

      const trim = new THREE.Mesh(this.ringGeo, goldMat);
      trim.scale.set(3.2, 3.2, 1.0);
      trim.rotation.x = Math.PI * 0.5;
      trim.position.set(0, -0.7, side * 0.25);
      pauldron.add(trim);

      // 3 crisp outward-pointing shoulder spikes
      const sp1 = new THREE.Mesh(this.spikeGeo, highlightMat);
      sp1.scale.set(1.75, 4.4, 1.75);
      sp1.position.set(0.3, 1.7, side * 2.4);
      sp1.rotation.x = side * 0.72;
      sp1.rotation.z = -0.15;
      pauldron.add(sp1);

      const sp2 = new THREE.Mesh(this.spikeGeo, armorMat);
      sp2.scale.set(1.4, 3.3, 1.4);
      sp2.position.set(-1.1, 2.0, side * 1.4);
      sp2.rotation.x = side * 0.42;
      sp2.rotation.z = 0.28;
      pauldron.add(sp2);

      const sp3 = new THREE.Mesh(this.spikeGeo, armorMat);
      sp3.scale.set(1.2, 2.7, 1.2);
      sp3.position.set(1.5, 0.8, side * 2.6);
      sp3.rotation.x = side * 1.05;
      pauldron.add(sp3);
    }

    // 5. STITCHED SADDLE-BROWN LEATHER BACKPACK / SATCHEL ON HER BACK + OVERFLOWING GOLDEN FOOD NUGGETS
    // Mounted directly behind her upper back & pauldrons (matching Side, Back, Top/Dorsal, Isometric views!)
    const backpackPivot = new THREE.Group();
    backpackPivot.position.set(-1.5, 8.6, 0);
    upperTorsoPivot.add(backpackPivot);

    // Tilted satchel sub-group resting along her sloped back (+0.26 around Z leans top slightly rearward like Side Profile)
    const packBodyGroup = new THREE.Group();
    packBodyGroup.rotation.z = 0.26;
    backpackPivot.add(packBodyGroup);

    // Main stitched leather satchel body (rounded rectangular canvas silhouette)
    const packCore = new THREE.Mesh(this.boxGeo, leatherMat);
    packCore.scale.set(6.8, 9.2, 8.6);
    packCore.position.set(-1.2, 1.2, 0);
    packCore.castShadow = castShadow;
    packCore.receiveShadow = true;
    packBodyGroup.add(packCore);

    // Sculpted bulging leather back belly & rounded lower sack pouch (eliminates boxy edges!)
    const packBelly = new THREE.Mesh(this.sphereGeo, leatherMat);
    packBelly.scale.set(4.3, 5.2, 4.9);
    packBelly.position.set(-2.2, 0.6, 0);
    packBelly.castShadow = castShadow;
    packBodyGroup.add(packBelly);

    // Stitched leather open rim collar around the top mouth of the backpack
    const packRim = new THREE.Mesh(this.ringGeo, strapMat);
    packRim.scale.set(3.8, 4.6, 1.45);
    packRim.rotation.x = Math.PI * 0.5;
    packRim.position.set(-1.2, 5.75, 0);
    packBodyGroup.add(packRim);

    // Dark recessed interior mouth (clearly reads as empty hollow satchel when carryingAmount === 0!)
    const packInterior = new THREE.Mesh(this.cylGeo, this.workerCavityMat);
    packInterior.scale.set(3.55, 0.9, 4.35);
    packInterior.position.set(-1.2, 5.65, 0);
    packBodyGroup.add(packInterior);

    // Rear leather vertical straps + horizontal cinch belt + antique bronze buckle (matches Back View 180°)
    for (const side of [-1, 1]) {
      const rearStrap = new THREE.Mesh(this.boxGeo, strapMat);
      rearStrap.scale.set(0.8, 8.6, 1.25);
      rearStrap.position.set(-5.0, 1.2, side * 2.1);
      packBodyGroup.add(rearStrap);
    }

    const cinchBelt = new THREE.Mesh(this.boxGeo, strapMat);
    cinchBelt.scale.set(1.0, 1.4, 8.9);
    cinchBelt.position.set(-4.95, 1.1, 0);
    packBodyGroup.add(cinchBelt);

    const buckleFrame = new THREE.Mesh(this.boxGeo, goldMat);
    buckleFrame.scale.set(0.75, 2.1, 2.1);
    buckleFrame.position.set(-5.35, 1.1, 0);
    packBodyGroup.add(buckleFrame);

    // 2 flanking leather side pouches (visible in Front 3/4, Back, Top/Dorsal, and Isometric views!)
    for (const side of [-1, 1]) {
      const pouchGroup = new THREE.Group();
      pouchGroup.position.set(-1.3, 0.3, side * 5.25);
      packBodyGroup.add(pouchGroup);

      const pouchMain = new THREE.Mesh(this.sphereGeo, leatherMat);
      pouchMain.scale.set(2.8, 3.7, 1.85);
      pouchMain.castShadow = castShadow;
      pouchGroup.add(pouchMain);

      const pouchFlap = new THREE.Mesh(this.boxGeo, strapMat);
      pouchFlap.scale.set(4.1, 1.45, 2.5);
      pouchFlap.position.set(0, 2.1, side * 0.25);
      pouchGroup.add(pouchFlap);

      const pouchStrap = new THREE.Mesh(this.boxGeo, strapMat);
      pouchStrap.scale.set(1.0, 4.4, 0.65);
      pouchStrap.position.set(0, 0.1, side * 1.55);
      pouchGroup.add(pouchStrap);

      const pouchClasp = new THREE.Mesh(this.boxGeo, goldMat);
      pouchClasp.scale.set(1.15, 0.9, 0.6);
      pouchClasp.position.set(0, 0.85, side * 1.72);
      pouchGroup.add(pouchClasp);
    }

    // Twin leather shoulder harness straps wrapping from pack top over her dark pauldrons onto chest
    for (const side of [-1, 1]) {
      addSegmentBetween(
        backpackPivot,
        new THREE.Vector3(0.4, 4.2, side * 3.1),
        new THREE.Vector3(5.2, 2.4, side * 4.4),
        0.72,
        strapMat,
        false
      );
      addSegmentBetween(
        backpackPivot,
        new THREE.Vector3(5.2, 2.4, side * 4.4),
        new THREE.Vector3(6.8, -2.0, side * 3.3),
        0.65,
        strapMat,
        false
      );
    }

    // OVERFLOWING GOLDEN-AMBER FOOD NUGGETS INSIDE OPEN BACKPACK (7 faceted glowing chunks!)
    const backpackFoodGroup = new THREE.Group();
    backpackFoodGroup.position.set(-1.2, 6.4, 0);
    packBodyGroup.add(backpackFoodGroup);

    const nuggetSpecs = [
      { x: 0.0, y: 2.05, z: 0.0, sx: 2.9, sy: 2.6, sz: 2.9, rx: 0.3, ry: 0.4, rz: 0.1 },
      { x: -1.5, y: 1.25, z: -2.05, sx: 2.45, sy: 2.2, sz: 2.35, rx: 0.6, ry: 1.1, rz: 0.2 },
      { x: -1.3, y: 1.3, z: 2.15, sx: 2.5, sy: 2.25, sz: 2.4, rx: 0.2, ry: 2.0, rz: 0.5 },
      { x: 1.45, y: 1.1, z: -1.55, sx: 2.3, sy: 2.05, sz: 2.25, rx: 0.8, ry: 0.7, rz: 0.3 },
      { x: 1.5, y: 1.15, z: 1.6, sx: 2.35, sy: 2.1, sz: 2.3, rx: 0.4, ry: 1.6, rz: 0.7 },
      { x: -1.85, y: 0.55, z: 0.1, sx: 2.4, sy: 2.05, sz: 2.55, rx: 0.5, ry: 0.9, rz: 0.4 },
      { x: 0.35, y: 3.1, z: 0.35, sx: 2.15, sy: 1.95, sz: 2.15, rx: 0.9, ry: 0.3, rz: 0.6 },
    ];
    for (const n of nuggetSpecs) {
      const chunk = new THREE.Mesh(this.crystalGeo, foodMat);
      chunk.scale.set(n.sx, n.sy, n.sz);
      chunk.position.set(n.x, n.y, n.z);
      chunk.rotation.set(n.rx, n.ry, n.rz);
      chunk.castShadow = false;
      backpackFoodGroup.add(chunk);
    }
    backpackFoodGroup.visible = false;

    // 6. TWIN ARTICULATED 3-CLAWED HARVESTING ARMS (SHOULDER + ELBOW PIVOTS)
    const buildArm = (side: -1 | 1): { armPivot: THREE.Group; forearmPivot: THREE.Group } => {
      const armPivot = new THREE.Group();
      armPivot.position.set(4.6, 8.6, side * 6.3);

      const pShoulder = new THREE.Vector3(0, 0, 0);
      const pElbow = new THREE.Vector3(3.2, -4.2, side * 2.5);
      const relWrist = new THREE.Vector3(5.8, -2.0, side * 0.7);

      addSegmentBetween(armPivot, pShoulder, pElbow, 1.4, armorMat, castShadow);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.copy(pElbow);
      armPivot.add(forearmPivot);

      const elbow = new THREE.Mesh(this.sphereGeo, jointMat);
      elbow.scale.setScalar(1.45);
      forearmPivot.add(elbow);

      const elbowSpur = new THREE.Mesh(this.spikeGeo, highlightMat);
      elbowSpur.scale.set(1.05, 2.7, 1.05);
      elbowSpur.position.set(-0.7, 0.5, side * 0.9);
      elbowSpur.rotation.z = 0.85;
      elbowSpur.rotation.x = side * 0.45;
      forearmPivot.add(elbowSpur);

      addSegmentBetween(forearmPivot, new THREE.Vector3(0, 0, 0), relWrist, 1.32, highlightMat, castShadow);

      const vambraceSpike = new THREE.Mesh(this.spikeGeo, armorMat);
      vambraceSpike.scale.set(0.9, 2.2, 0.9);
      vambraceSpike.position.set(2.8, -0.7, side * 1.2);
      vambraceSpike.rotation.x = side * 1.05;
      forearmPivot.add(vambraceSpike);

      const clawOffsets = [
        { dx: 2.9, dy: -1.0, dz: -0.85 },
        { dx: 3.4, dy: -1.35, dz: 0.15 },
        { dx: 2.75, dy: -1.6, dz: 1.1 },
      ];
      for (const co of clawOffsets) {
        const clawEnd = new THREE.Vector3(relWrist.x + co.dx, relWrist.y + co.dy, relWrist.z + side * co.dz);
        addSegmentBetween(forearmPivot, relWrist, clawEnd, 0.48, highlightMat, false);
      }

      upperTorsoPivot.add(armPivot);
      return { armPivot, forearmPivot };
    };

    const leftArmRig = buildArm(-1);
    const rightArmRig = buildArm(1);

    // 7. 4 ARTICULATED SPINY INSECT WALKING LEGS (HIP + KNEE PIVOTS, GROUNDED AT Y = 0)
    const buildWalkingLeg = (
      rootPt: THREE.Vector3,
      kneePt: THREE.Vector3,
      footPt: THREE.Vector3,
      side: -1 | 1
    ): QueenLegRig => {
      const hipPivot = new THREE.Group();
      hipPivot.position.copy(rootPt);
      scaleGroup.add(hipPivot);

      const relKnee = new THREE.Vector3().subVectors(kneePt, rootPt);
      const relFoot = new THREE.Vector3().subVectors(footPt, kneePt);

      const coxa = new THREE.Mesh(this.sphereGeo, armorMat);
      coxa.scale.setScalar(1.85);
      hipPivot.add(coxa);

      addSegmentBetween(hipPivot, new THREE.Vector3(0, 0, 0), relKnee, 1.5, armorMat, false);

      const kneePivot = new THREE.Group();
      kneePivot.position.copy(relKnee);
      hipPivot.add(kneePivot);

      const knee = new THREE.Mesh(this.sphereGeo, highlightMat);
      knee.scale.setScalar(1.65);
      kneePivot.add(knee);

      const kneeSpike = new THREE.Mesh(this.spikeGeo, highlightMat);
      kneeSpike.scale.set(1.08, 2.7, 1.08);
      kneeSpike.position.set(0, 1.2, side * 0.55);
      kneeSpike.rotation.x = side * 0.35;
      kneePivot.add(kneeSpike);

      addSegmentBetween(kneePivot, new THREE.Vector3(0, 0, 0), relFoot, 1.2, armorMat, false);

      for (let tFrac = 0.28; tFrac <= 0.72; tFrac += 0.22) {
        const spPos = new THREE.Vector3().lerpVectors(new THREE.Vector3(0, 0, 0), relFoot, tFrac);
        const barb = new THREE.Mesh(this.spikeGeo, highlightMat);
        barb.scale.set(0.68, 1.95, 0.68);
        barb.position.set(spPos.x - 0.45, spPos.y, spPos.z + side * 0.55);
        barb.rotation.z = 0.95;
        barb.rotation.x = side * 0.75;
        kneePivot.add(barb);
      }

      const ankleCuff = new THREE.Mesh(this.ringGeo, goldMat);
      ankleCuff.scale.set(1.18, 1.18, 0.95);
      ankleCuff.rotation.x = Math.PI * 0.5;
      ankleCuff.position.set(relFoot.x, relFoot.y + 1.2, relFoot.z);
      kneePivot.add(ankleCuff);

      const footTip = new THREE.Vector3(
        relFoot.x + (rootPt.x >= 0 ? 2.5 : -2.2),
        relFoot.y - 0.15,
        relFoot.z + side * 1.9
      );
      addSegmentBetween(kneePivot, relFoot, footTip, 0.72, highlightMat, false);

      return { hipPivot, kneePivot, side };
    };

    const midLeft = buildWalkingLeg(
      new THREE.Vector3(0.4, 11.2, -3.8),
      new THREE.Vector3(5.6, 14.8, -11.4),
      new THREE.Vector3(9.0, 0.45, -15.2),
      -1
    );
    const midRight = buildWalkingLeg(
      new THREE.Vector3(0.4, 11.2, 3.8),
      new THREE.Vector3(5.6, 14.8, 11.4),
      new THREE.Vector3(9.0, 0.45, 15.2),
      1
    );
    const hindLeft = buildWalkingLeg(
      new THREE.Vector3(-3.8, 10.6, -4.2),
      new THREE.Vector3(-9.8, 15.2, -12.2),
      new THREE.Vector3(-14.4, 0.45, -16.4),
      -1
    );
    const hindRight = buildWalkingLeg(
      new THREE.Vector3(-3.8, 10.6, 4.2),
      new THREE.Vector3(-9.8, 15.2, 12.2),
      new THREE.Vector3(-14.4, 0.45, 16.4),
      1
    );

    // 8. HEAD, DARK FACETED COMPOUND EYES, COMPACT HEAD SPIKES, ANTENNAE & BRONZE MANDIBLES
    const neck = new THREE.Mesh(this.cylGeo, jointMat);
    neck.scale.set(2.0, 3.5, 2.0);
    neck.position.set(5.8, 12.0, 0);
    neck.rotation.z = -0.3;
    upperTorsoPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(7.4, 14.4, 0);
    headPivot.rotation.z = -0.18;
    upperTorsoPivot.add(headPivot);

    const cranium = new THREE.Mesh(this.sphereGeo, armorMat);
    cranium.scale.set(4.3, 3.9, 4.1);
    cranium.castShadow = castShadow;
    cranium.receiveShadow = true;
    headPivot.add(cranium);

    const browShield = new THREE.Mesh(this.sphereGeo, highlightMat);
    browShield.scale.set(3.1, 1.8, 3.7);
    browShield.position.set(1.4, 1.9, 0);
    headPivot.add(browShield);

    const snout = new THREE.Mesh(this.sphereGeo, jointMat);
    snout.scale.set(2.5, 2.1, 2.3);
    snout.position.set(2.2, -1.4, 0);
    headPivot.add(snout);

    // Compact worker crown ridge spikes (smaller & sharper than the Queen's royal crown)
    const headCrestCenter = new THREE.Mesh(this.spikeGeo, highlightMat);
    headCrestCenter.scale.set(1.15, 2.8, 1.15);
    headCrestCenter.position.set(0.3, 3.8, 0);
    headCrestCenter.rotation.z = 0.25;
    headPivot.add(headCrestCenter);

    for (const side of [-1, 1]) {
      const browSpike = new THREE.Mesh(this.spikeGeo, armorMat);
      browSpike.scale.set(0.95, 2.35, 0.95);
      browSpike.position.set(-0.2, 3.2, side * 1.95);
      browSpike.rotation.x = side * 0.48;
      browSpike.rotation.z = 0.35;
      headPivot.add(browSpike);

      // Faceted dark glossy compound eyes
      const eye = new THREE.Mesh(this.sphereGeo, eyeMat);
      eye.scale.set(1.8, 1.4, 1.1);
      eye.position.set(2.35, 0.35, side * 3.1);
      eye.rotation.y = side * -0.35;
      eye.rotation.z = 0.22;
      headPivot.add(eye);

      const cheek = new THREE.Mesh(this.spikeGeo, highlightMat);
      cheek.scale.set(1.0, 2.35, 0.85);
      cheek.position.set(1.3, -1.1, side * 3.1);
      cheek.rotation.z = -1.1;
      cheek.rotation.x = side * 0.45;
      headPivot.add(cheek);
    }

    // Articulated curved antennae (left & right pivots with bronze base sockets)
    const buildAntenna = (side: -1 | 1): THREE.Group => {
      const antPivot = new THREE.Group();
      antPivot.position.set(2.3, 1.9, side * 1.3);
      headPivot.add(antPivot);

      const antMesh = new THREE.Mesh(this.queenAntennaGeo, mandibleMat);
      antMesh.scale.set(0.9, 0.9, side * 0.9);
      antPivot.add(antMesh);

      const antSocket = new THREE.Mesh(this.sphereGeo, goldMat);
      antSocket.scale.setScalar(0.68);
      antPivot.add(antSocket);
      return antPivot;
    };
    const leftAntennaPivot = buildAntenna(-1);
    const rightAntennaPivot = buildAntenna(1);

    // Striated curved bronze mandibles reparented inside headPivot
    mandibles.position.set(2.3, -2.0, 0);
    headPivot.add(mandibles);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.queenMandibleGeo, mandibleMat);
      jaw.scale.set(0.92, 0.92, side * 0.92);
      mandibles.add(jaw);

      const jawGuard = new THREE.Mesh(this.sphereGeo, highlightMat);
      jawGuard.scale.set(1.0, 0.95, 0.85);
      jawGuard.position.set(0.65, -0.1, side * 1.35);
      mandibles.add(jawGuard);
    }

    // 9. HARVEST SCOOP NUGGET & DEPOSIT POUR CASCADE PROPS (child of upperTorsoPivot)
    const scoopNuggetMesh = new THREE.Mesh(this.crystalGeo, foodMat);
    scoopNuggetMesh.scale.setScalar(2.4);
    scoopNuggetMesh.visible = false;
    upperTorsoPivot.add(scoopNuggetMesh);

    const depositPourGroup = new THREE.Group();
    depositPourGroup.visible = false;
    upperTorsoPivot.add(depositPourGroup);

    const pourNuggetA = new THREE.Mesh(this.crystalGeo, foodMat);
    const pourNuggetB = new THREE.Mesh(this.crystalGeo, foodMat);
    const pourNuggetC = new THREE.Mesh(this.crystalGeo, foodMat);
    pourNuggetA.scale.setScalar(2.35);
    pourNuggetB.scale.setScalar(2.0);
    pourNuggetC.scale.setScalar(1.85);
    depositPourGroup.add(pourNuggetA, pourNuggetB, pourNuggetC);

    // Legacy front foodCarryMesh kept hidden (all food is carried ON HER BACK inside the leather satchel!)
    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, foodMat);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      resourceWorker: {
        scaleGroup,
        upperTorsoPivot,
        headPivot,
        gasterPivot,
        leftAntennaPivot,
        rightAntennaPivot,
        leftArmPivot: leftArmRig.armPivot,
        rightArmPivot: rightArmRig.armPivot,
        leftForearmPivot: leftArmRig.forearmPivot,
        rightForearmPivot: rightArmRig.forearmPivot,
        legPivots: {
          midLeft,
          midRight,
          hindLeft,
          hindRight,
        },
        backpackPivot,
        backpackFoodGroup,
        scoopNuggetMesh,
        depositPourGroup,
        depositPourNuggets: [pourNuggetA, pourNuggetB, pourNuggetC],
      },
      caste: 'worker',
      queenType: 'standard',
      teamColorKey: team,
      isCloaked,
    };
  }

  /**
   * Creates redesigned 3D Spitter Acid Projectiles (zero per-projectile material allocations):
   *  - Base ('acid'): elongated bubbling corrosive bio-acid spit glob with 3 orbiting droplets & luminous lime wake
   *  - Heavy ('acid_heavy'): massive pressurized multi-lobed acid mortar shell banded in dark chitin with golden-lime splash wake
   */
  public createAcidProjectileRig(isHeavy: boolean): AcidProjectileRig {
    const root = new THREE.Group();
    const spinGroup = new THREE.Group();
    const scaleMult = isHeavy ? 1.55 : 1.05;
    spinGroup.scale.setScalar(scaleMult);
    root.add(spinGroup);

    const coreMat = isHeavy ? this.acidProjHeavyCoreMat : this.acidProjCoreMat;
    const wakeMat = isHeavy ? this.acidProjHeavyWakeMat : this.acidProjWakeMat;

    // Elongated sculpted molten acid globule oriented along +X
    const mainGlob = new THREE.Mesh(this.sphereGeo, coreMat);
    mainGlob.scale.set(isHeavy ? 6.2 : 5.4, isHeavy ? 4.3 : 2.9, isHeavy ? 4.3 : 2.9);
    spinGroup.add(mainGlob);

    // Front pressurized nose bulge
    const noseGlob = new THREE.Mesh(this.sphereGeo, this.acidProjDropletMat);
    noseGlob.scale.set(isHeavy ? 3.4 : 2.5, isHeavy ? 2.8 : 1.9, isHeavy ? 2.8 : 1.9);
    noseGlob.position.set(isHeavy ? 4.4 : 3.5, 0, 0);
    spinGroup.add(noseGlob);

    if (isHeavy) {
      // Heavy Artillery Acid Mortar Shell: twin dark forged-chitin pressure collar bands + dorsal lobes
      for (const ox of [-1.8, 1.8]) {
        const band = new THREE.Mesh(this.ringGeo, this.queenArmorHighlightMat);
        band.scale.set(4.1, 4.1, 2.2);
        band.rotation.y = Math.PI * 0.5;
        band.position.set(ox, 0, 0);
        spinGroup.add(band);
      }
      for (let li = 0; li < 4; li++) {
        const a = (li / 4) * Math.PI * 2;
        const lobe = new THREE.Mesh(this.sphereGeo, this.acidProjDropletMat);
        lobe.scale.set(2.2, 1.8, 1.8);
        lobe.position.set(0, Math.cos(a) * 3.4, Math.sin(a) * 3.4);
        spinGroup.add(lobe);
      }
    }

    // 3 trailing orbiting corrosive acid droplets streaming off the globule
    const makeDroplet = (ox: number, oy: number, oz: number, r: number): THREE.Mesh => {
      const d = new THREE.Mesh(this.sphereGeo, this.acidProjDropletMat);
      d.scale.set(r * 1.4, r, r);
      d.position.set(ox, oy, oz);
      spinGroup.add(d);
      return d;
    };
    const droplets: [THREE.Mesh, THREE.Mesh, THREE.Mesh] = [
      makeDroplet(-5.2, 1.7, 1.1, isHeavy ? 1.45 : 1.1),
      makeDroplet(-6.8, -1.4, 1.6, isHeavy ? 1.2 : 0.9),
      makeDroplet(-8.4, 0.5, -1.5, isHeavy ? 1.05 : 0.78),
    ];

    // Luminous corrosive plasma wake cone trailing along -X
    const wakeMesh = new THREE.Mesh(this.turretBoltWakeGeo, wakeMat);
    wakeMesh.scale.set(isHeavy ? 1.8 : 1.2, isHeavy ? 1.8 : 1.05, isHeavy ? 1.8 : 1.05);
    root.add(wakeMesh);

    return { root, spinGroup, wakeMesh, droplets, isHeavy };
  }

  /**
   * Builds the 3D Soldier ("Soldat") faithful to the 8-view turnaround sheet:
   *  - Semi-reared armored obsidian-slate ant warrior with bronze-rimmed riveted plates
   *  - Horned battle helm, glowing amber-crimson eyes, curved bronze-ivory serrated mandibles & jointed antennae
   *  - Twin jagged spiked pauldrons + muscular armored claw-arms reaching forward for alternating slashes
   *  - Curved segmented gaster with dorsal ridge spines & glowing golden-amber ventral nodes
   */
  private buildSoldierRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const scaleGroup = new THREE.Group();
    scaleGroup.scale.setScalar(1.08);
    bodyPivot.add(scaleGroup);

    const armorMat = this.queenArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const jointMat = this.queenJointMat;
    const mandibleMat = this.mandibleMat;
    const eyeMat = this.eyeAmberMat;
    const teamPalette = TEAM_HEX[team] ?? TEAM_HEX.red;

    shadow.scale.setScalar(20);
    selectionRing.scale.setScalar(22);

    // 1. Segmented Armored Gaster (-X rear) with glowing amber ventral nodes & dorsal spikes
    const gasterPivot = new THREE.Group();
    gasterPivot.position.set(-4.5, 9.2, 0);
    scaleGroup.add(gasterPivot);

    const gasterBody = new THREE.Mesh(this.gasterGeo, armorMat);
    gasterBody.scale.set(8.6, 5.8, 5.6);
    gasterBody.rotation.z = Math.PI * 0.5 - 0.16;
    gasterBody.position.set(-7.2, 0.2, 0);
    gasterBody.castShadow = castShadow;
    gasterPivot.add(gasterBody);

    for (let si = 0; si < 4; si++) {
      const ox = -3.4 - si * 2.8;
      const rad = 5.4 - Math.abs(si - 1.3) * 1.1;
      const plate = new THREE.Mesh(this.ringGeo, armorHiMat);
      plate.scale.set(rad, rad * 0.96, 1.5);
      plate.rotation.y = Math.PI * 0.5;
      plate.position.set(ox, 0.35 - si * 0.3, 0);
      gasterPivot.add(plate);

      const sp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      sp.scale.set(1.0, 3.0 - si * 0.3, 1.0);
      sp.position.set(ox, rad + 0.6, 0);
      sp.rotation.z = 0.28;
      gasterPivot.add(sp);
    }

    // Glowing golden-amber underside nodes on gaster (matching profile & rear turnaround views)
    for (const side of [-1, 1]) {
      for (let ni = 0; ni < 3; ni++) {
        const node = new THREE.Mesh(this.sphereGeo, eyeMat);
        node.scale.set(1.3, 1.1, 1.1);
        node.position.set(-4.5 - ni * 2.8, -2.9 - ni * 0.2, side * (3.8 - ni * 0.6));
        gasterPivot.add(node);
      }
    }

    // 2. Semi-Reared Spiked Armored Thorax + Pauldrons
    const upperTorsoPivot = new THREE.Group();
    upperTorsoPivot.position.set(0.5, 9.5, 0);
    scaleGroup.add(upperTorsoPivot);

    const thorax = new THREE.Mesh(this.sphereGeo, armorMat);
    thorax.scale.set(5.4, 5.8, 4.6);
    thorax.position.set(1.4, 3.8, 0);
    thorax.rotation.z = -0.25;
    thorax.castShadow = castShadow;
    upperTorsoPivot.add(thorax);

    const chestPlate = new THREE.Mesh(this.sphereGeo, armorHiMat);
    chestPlate.scale.set(4.0, 4.6, 4.8);
    chestPlate.position.set(3.2, 4.5, 0);
    upperTorsoPivot.add(chestPlate);

    const chestTrim = new THREE.Mesh(this.ringGeo, bronzeMat);
    chestTrim.scale.set(4.1, 4.1, 1.3);
    chestTrim.rotation.y = Math.PI * 0.5;
    chestTrim.position.set(3.0, 4.8, 0);
    upperTorsoPivot.add(chestTrim);

    // Dorsal spine ridge spikes
    for (let di = 0; di < 3; di++) {
      const dsp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      dsp.scale.set(1.2, 3.8 - di * 0.4, 1.2);
      dsp.position.set(-1.2 - di * 1.6, 8.8 - di * 1.2, 0);
      dsp.rotation.z = 0.55;
      upperTorsoPivot.add(dsp);
    }

    // Twin dramatic spiked armored pauldrons
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
      pauldron.scale.set(3.8, 2.8, 3.8);
      pauldron.position.set(2.2, 6.2, side * 4.8);
      pauldron.rotation.x = side * 0.55;
      pauldron.castShadow = castShadow;
      upperTorsoPivot.add(pauldron);

      for (let pi = 0; pi < 2; pi++) {
        const pSp = new THREE.Mesh(this.spikeGeo, mandibleMat);
        pSp.scale.set(1.15, 4.4 - pi * 1.0, 1.15);
        pSp.position.set(1.6 - pi * 1.5, 8.5 - pi * 0.6, side * (6.2 - pi * 0.6));
        pSp.rotation.x = side * (0.48 + pi * 0.16);
        pSp.rotation.z = 0.25;
        upperTorsoPivot.add(pSp);
      }
    }

    // 3. Muscular Armored Raptorial Claw-Arms (reaching forward for fierce alternating slashes)
    const buildClawArm = (side: -1 | 1) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(3.6, 5.2, side * 5.4);
      upperTorsoPivot.add(armPivot);

      const upperArm = new THREE.Mesh(this.cylGeo, armorMat);
      upperArm.scale.set(1.75, 6.8, 1.75);
      upperArm.position.set(2.2, -1.8, side * 1.2);
      upperArm.rotation.z = 0.65;
      upperArm.rotation.x = side * 0.35;
      upperArm.castShadow = castShadow;
      armPivot.add(upperArm);

      const elbowSp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      elbowSp.scale.set(1.0, 3.2, 1.0);
      elbowSp.position.set(3.8, -3.4, side * 2.4);
      elbowSp.rotation.z = 0.9;
      armPivot.add(elbowSp);

      const forearmPivot = new THREE.Group();
      forearmPivot.position.set(4.2, -3.6, side * 2.1);
      armPivot.add(forearmPivot);

      const vambrace = new THREE.Mesh(this.cylGeo, armorHiMat);
      vambrace.scale.set(1.55, 6.2, 1.55);
      vambrace.position.set(2.8, -0.6, side * 0.2);
      vambrace.rotation.z = -1.25;
      vambrace.castShadow = castShadow;
      forearmPivot.add(vambrace);

      // 3 sharp bronze-ivory raptorial claw fingers
      for (let ci = -1; ci <= 1; ci++) {
        const claw = new THREE.Mesh(this.spikeGeo, mandibleMat);
        claw.scale.set(0.75, 4.2, 0.75);
        claw.position.set(6.4, -1.5 + ci * 0.3, side * (0.2 + ci * 1.1));
        claw.rotation.z = -1.75;
        claw.rotation.y = ci * 0.22;
        forearmPivot.add(claw);
      }

      return { armPivot, forearmPivot };
    };
    const leftArm = buildClawArm(-1);
    const rightArm = buildClawArm(1);

    // 4. Horned Battle-Helm Head + Glowing Eyes + Curved Bronze Mandibles + Antennae
    const headPivot = new THREE.Group();
    headPivot.position.set(5.4, 8.6, 0);
    upperTorsoPivot.add(headPivot);

    const skull = new THREE.Mesh(this.sphereGeo, armorHiMat);
    skull.scale.set(4.6, 4.2, 4.2);
    skull.position.set(2.4, 0.4, 0);
    skull.castShadow = castShadow;
    headPivot.add(skull);

    // 2 crown war-horns + 2 cheek spikes
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(this.spikeGeo, mandibleMat);
      horn.scale.set(1.2, 5.4, 1.2);
      horn.position.set(1.2, 4.8, side * 2.2);
      horn.rotation.x = side * 0.36;
      horn.rotation.z = 0.22;
      headPivot.add(horn);

      const cheekSp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      cheekSp.scale.set(0.95, 3.0, 0.95);
      cheekSp.position.set(2.0, 2.2, side * 4.2);
      cheekSp.rotation.x = side * 0.85;
      headPivot.add(cheekSp);

      const eye = new THREE.Mesh(this.sphereGeo, eyeMat);
      eye.scale.set(1.5, 1.15, 1.0);
      eye.position.set(4.8, 0.9, side * 2.6);
      headPivot.add(eye);

      const ant = new THREE.Mesh(this.queenAntennaGeo, jointMat);
      ant.scale.set(0.45, 0.45, side < 0 ? -0.45 : 0.45);
      ant.position.set(4.6, 2.6, side * 1.4);
      headPivot.add(ant);
    }

    // Reparent mandibles under headPivot
    mandibles.position.set(6.0, -1.2, 0);
    headPivot.add(mandibles);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.queenMandibleGeo, mandibleMat);
      jaw.scale.set(0.76, 0.76, side < 0 ? -0.76 : 0.76);
      jaw.position.set(0.2, 0, side * 1.4);
      mandibles.add(jaw);
    }

    // 5. 4 Sturdy Armored Legs grounded cleanly at Y = 0
    this.addArticulatedLegs(
      leftLegs,
      rightLegs,
      [-2.8, 2.6],
      7.4,
      7.2,
      2.6,
      jointMat,
      castShadow
    );

    // 6. Crescent Melee Claw-Slash VFX
    const slashGroup = new THREE.Group();
    slashGroup.position.set(12.0, 4.0, 0);
    slashGroup.visible = false;
    upperTorsoPivot.add(slashGroup);

    const slashGeo = this.trackGeo(new THREE.RingGeometry(7.2, 11.8, 16, 1, -Math.PI * 0.42, Math.PI * 0.84));
    const slashMat = new THREE.MeshBasicMaterial({
      color: team === 'red' ? 0xfbbf24 : teamPalette.glow,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const slashArc = new THREE.Mesh(slashGeo, slashMat);
    slashArc.rotation.x = Math.PI * 0.5;
    slashArc.renderOrder = 10;
    slashGroup.add(slashArc);

    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      soldierRig: {
        scaleGroup,
        upperTorsoPivot,
        headPivot,
        gasterPivot,
        leftArmPivot: leftArm.armPivot,
        rightArmPivot: rightArm.armPivot,
        leftForearmPivot: leftArm.forearmPivot,
        rightForearmPivot: rightArm.forearmPivot,
        slashGroup,
        slashMat,
      },
      caste: 'soldier',
      queenType: 'standard',
      teamColorKey: team,
      isCloaked,
    };
  }

  /**
   * Builds the 3D Titan ("Titan - Apex Colossus") faithful to the 8-view turnaround sheet:
   *  - Massive towering armored dreadnought ant with giant twin upward-sweeping stag-beetle crown horns
   *  - Heavy overlapping beetle-plate torso, huge spiked shoulder war-horns, colossal smashing gauntlets
   *  - Glowing molten-amber (or fiery magma for Fire Queen) ventral abdomen nodes + seismic ground shockwave ring
   */
  private buildTitanRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    queenType: QueenType,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const isFire = queenType === 'fire';
    const scaleGroup = new THREE.Group();
    scaleGroup.scale.setScalar(1.62);
    bodyPivot.add(scaleGroup);

    const armorMat = isFire
      ? this.getChitinMaterial(0x2d1714, 0.24, 0.45, 0x3f1008)
      : this.queenArmorMat;
    const armorHiMat = isFire
      ? this.getChitinMaterial(0x522119, 0.22, 0.56, 0x5c190a)
      : this.queenArmorHighlightMat;
    const hornMat = isFire ? this.fireEmissiveMat : this.mandibleMat;
    const bronzeMat = isFire ? this.fireEmissiveMat : this.harvesterBronzeTrimMat;
    const jointMat = this.queenJointMat;

    const ventMat = new THREE.MeshStandardMaterial({
      color: isFire ? 0xff7b29 : 0xfbbf24,
      emissive: isFire ? 0xea580c : 0xd97706,
      emissiveIntensity: 1.0,
      roughness: 0.22,
      metalness: 0.12,
    });

    shadow.scale.setScalar(31);
    selectionRing.scale.setScalar(34);

    // 1. Massive Spiked Armored Gaster (-X rear) tightly linked to thorax with armored waist & molten vents
    const gasterPivot = new THREE.Group();
    gasterPivot.position.set(-3.2, 10.4, 0);
    scaleGroup.add(gasterPivot);

    // Armored petiole waist bridge connecting thorax and gaster cleanly from top-down
    const waistBridge = new THREE.Mesh(this.sphereGeo, armorHiMat);
    waistBridge.scale.set(4.6, 4.4, 4.6);
    waistBridge.position.set(1.2, 0.8, 0);
    gasterPivot.add(waistBridge);

    const gasterBody = new THREE.Mesh(this.gasterGeo, armorMat);
    gasterBody.scale.set(8.8, 6.6, 6.6);
    gasterBody.rotation.z = Math.PI * 0.5 - 0.16;
    gasterBody.position.set(-5.2, 0.4, 0);
    gasterBody.castShadow = castShadow;
    gasterPivot.add(gasterBody);

    for (let si = 0; si < 4; si++) {
      const ox = -1.6 - si * 2.6;
      const rad = 6.2 - Math.abs(si - 1.2) * 1.15;
      const plate = new THREE.Mesh(this.ringGeo, armorHiMat);
      plate.scale.set(rad, rad * 0.96, 1.8);
      plate.rotation.y = Math.PI * 0.5;
      plate.position.set(ox, 0.6 - si * 0.25, 0);
      gasterPivot.add(plate);

      const sp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      sp.scale.set(1.3, 3.8 - si * 0.3, 1.3);
      sp.position.set(ox, rad + 0.9, 0);
      sp.rotation.z = 0.28;
      gasterPivot.add(sp);
    }

    for (const side of [-1, 1]) {
      for (let ni = 0; ni < 3; ni++) {
        const node = new THREE.Mesh(this.sphereGeo, ventMat);
        node.scale.set(1.65, 1.35, 1.35);
        node.position.set(-2.4 - ni * 2.7, -2.6 - ni * 0.15, side * (4.6 - ni * 0.55));
        gasterPivot.add(node);
      }
      // Dorsal molten flank vent visible from RTS top-down camera
      const dorsalVent = new THREE.Mesh(this.sphereGeo, ventMat);
      dorsalVent.scale.set(1.5, 1.1, 1.3);
      dorsalVent.position.set(-2.2, 4.4, side * 3.6);
      gasterPivot.add(dorsalVent);
    }

    // 2. Heavy Layered Beetle-Plate Thorax & Towering Jagged Pauldron Horns
    const upperTorsoPivot = new THREE.Group();
    upperTorsoPivot.position.set(0.6, 10.6, 0);
    scaleGroup.add(upperTorsoPivot);

    const thorax = new THREE.Mesh(this.sphereGeo, armorMat);
    thorax.scale.set(6.4, 6.8, 5.6);
    thorax.position.set(1.4, 4.4, 0);
    thorax.rotation.z = -0.22;
    thorax.castShadow = castShadow;
    upperTorsoPivot.add(thorax);

    const breastplate = new THREE.Mesh(this.sphereGeo, armorHiMat);
    breastplate.scale.set(4.8, 5.4, 5.8);
    breastplate.position.set(3.6, 5.2, 0);
    upperTorsoPivot.add(breastplate);

    // 3 heavy layered dorsal armor spine ridges
    for (let di = 0; di < 3; di++) {
      const dsp = new THREE.Mesh(this.spikeGeo, hornMat);
      dsp.scale.set(1.65, 5.6 - di * 0.6, 1.65);
      dsp.position.set(-1.4 - di * 2.0, 10.4 - di * 1.4, 0);
      dsp.rotation.z = 0.56;
      dsp.castShadow = castShadow;
      upperTorsoPivot.add(dsp);
    }

    // Iconic towering jagged Titan Pauldrons with sweeping war-horns
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
      pauldron.scale.set(4.8, 3.6, 4.8);
      pauldron.position.set(2.4, 7.2, side * 5.8);
      pauldron.rotation.x = side * 0.52;
      pauldron.castShadow = castShadow;
      upperTorsoPivot.add(pauldron);

      const giantShoulderHorn = new THREE.Mesh(this.spikeGeo, hornMat);
      giantShoulderHorn.scale.set(1.65, 7.6, 1.65);
      giantShoulderHorn.position.set(1.8, 11.4, side * 8.2);
      giantShoulderHorn.rotation.x = side * 0.44;
      giantShoulderHorn.rotation.z = 0.18;
      giantShoulderHorn.castShadow = castShadow;
      upperTorsoPivot.add(giantShoulderHorn);

      const subSp = new THREE.Mesh(this.spikeGeo, bronzeMat);
      subSp.scale.set(1.2, 4.8, 1.2);
      subSp.position.set(-0.6, 9.6, side * 7.2);
      subSp.rotation.x = side * 0.62;
      subSp.rotation.z = 0.45;
      upperTorsoPivot.add(subSp);
    }

    // 3. Colossal Armored Smash-Arms & Crushing Siege Gauntlets
    const buildSmashArm = (side: -1 | 1): THREE.Group => {
      const armPivot = new THREE.Group();
      armPivot.position.set(4.0, 6.2, side * 6.4);
      upperTorsoPivot.add(armPivot);

      const bicep = new THREE.Mesh(this.cylGeo, armorMat);
      bicep.scale.set(2.35, 7.6, 2.35);
      bicep.position.set(2.4, -2.0, side * 1.4);
      bicep.rotation.z = 0.58;
      bicep.rotation.x = side * 0.34;
      bicep.castShadow = castShadow;
      armPivot.add(bicep);

      const gauntlet = new THREE.Mesh(this.cylGeo, armorHiMat);
      gauntlet.scale.set(2.45, 7.4, 2.45);
      gauntlet.position.set(6.8, -4.4, side * 2.4);
      gauntlet.rotation.z = -1.18;
      gauntlet.castShadow = castShadow;
      armPivot.add(gauntlet);

      const knuckleGuard = new THREE.Mesh(this.spikeGeo, bronzeMat);
      knuckleGuard.scale.set(1.4, 4.4, 1.4);
      knuckleGuard.position.set(6.6, -2.6, side * 3.8);
      knuckleGuard.rotation.x = side * 0.72;
      armPivot.add(knuckleGuard);

      for (let ci = -1; ci <= 1; ci++) {
        const claw = new THREE.Mesh(this.spikeGeo, hornMat);
        claw.scale.set(1.05, 5.2, 1.05);
        claw.position.set(10.8, -5.8 + ci * 0.4, side * (2.4 + ci * 1.5));
        claw.rotation.z = -1.78;
        armPivot.add(claw);
      }
      return armPivot;
    };
    const leftArmPivot = buildSmashArm(-1);
    const rightArmPivot = buildSmashArm(1);

    // 4. Colossal Skull-Helm with Giant Twin Upward-Sweeping Stag-Beetle Crown Horns!
    const headPivot = new THREE.Group();
    headPivot.position.set(6.2, 9.8, 0);
    upperTorsoPivot.add(headPivot);

    const skull = new THREE.Mesh(this.sphereGeo, armorHiMat);
    skull.scale.set(5.4, 5.0, 5.0);
    skull.position.set(2.6, 0.4, 0);
    skull.castShadow = castShadow;
    headPivot.add(skull);

    // Central golden forehead crest + twin GIANT sweeping stag-beetle crown horns (defining Titan silhouette!)
    const crest = new THREE.Mesh(this.spikeGeo, bronzeMat);
    crest.scale.set(1.5, 4.8, 1.5);
    crest.position.set(4.8, 4.2, 0);
    crest.rotation.z = -0.35;
    headPivot.add(crest);

    for (const side of [-1, 1]) {
      const stagBase = new THREE.Mesh(this.cylGeo, hornMat);
      stagBase.scale.set(1.45, 7.8, 1.45);
      stagBase.position.set(2.8, 6.2, side * 3.4);
      stagBase.rotation.x = side * 0.42;
      stagBase.rotation.z = -0.25;
      stagBase.castShadow = castShadow;
      headPivot.add(stagBase);

      const stagTip = new THREE.Mesh(this.spikeGeo, hornMat);
      stagTip.scale.set(1.35, 7.6, 1.35);
      stagTip.position.set(4.4, 11.4, side * 4.4);
      stagTip.rotation.x = side * -0.22; // curves dramatically inward/upward like stag antlers!
      stagTip.rotation.z = -0.14;
      stagTip.castShadow = castShadow;
      headPivot.add(stagTip);

      const eye = new THREE.Mesh(this.sphereGeo, ventMat);
      eye.scale.set(1.75, 1.3, 1.15);
      eye.position.set(5.6, 1.0, side * 3.2);
      headPivot.add(eye);

      const ant = new THREE.Mesh(this.queenAntennaGeo, jointMat);
      ant.scale.set(0.55, 0.55, side < 0 ? -0.55 : 0.55);
      ant.position.set(5.4, 2.8, side * 1.8);
      headPivot.add(ant);
    }

    mandibles.position.set(7.0, -1.6, 0);
    headPivot.add(mandibles);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.queenMandibleGeo, hornMat);
      jaw.scale.set(0.95, 0.95, side < 0 ? -0.95 : 0.95);
      jaw.position.set(0.2, 0, side * 1.8);
      mandibles.add(jaw);
    }

    // 5. 4 Colossal Pillar Legs
    this.addArticulatedLegs(
      leftLegs,
      rightLegs,
      [-3.8, 3.2],
      11.5,
      11.2,
      4.4,
      jointMat,
      castShadow
    );

    // 6. Seismic Ground Slam Shockwave Ring VFX (grounded at Y = 1.2)
    const shockwaveMat = new THREE.MeshBasicMaterial({
      color: isFire ? 0xf97316 : 0xfbbf24,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shockwaveMesh = new THREE.Mesh(this.bldgSelGeo, shockwaveMat);
    shockwaveMesh.scale.set(36, 1, 36);
    shockwaveMesh.position.set(14, 1.25, 0);
    shockwaveMesh.visible = false;
    bodyPivot.add(shockwaveMesh);

    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      titanRig: {
        scaleGroup,
        upperTorsoPivot,
        headPivot,
        gasterPivot,
        leftArmPivot,
        rightArmPivot,
        ventMat,
        shockwaveMesh,
        shockwaveMat,
      },
      caste: 'titan',
      queenType,
      teamColorKey: isFire ? 'fire' : team,
      isCloaked,
    };
  }

  /**
   * Builds the dual-form 3D Spitter ("Cracheur" Form 1 & "Artilleur Lourd" Form 2) + integrated Egg Cocoon:
   *  - Form 1 (Base): 6-legged spiked armored ant with swollen rear gaster studded with glowing golden-amber
   *    acid sacs, flank pressure feed-tubes, glowing golden eyes, and dripping venom mouth
   *  - Form 2 (Heavy Artillery): adds the massive dorsal biological Acid Mortar Cannon mounted high over the
   *    thorax & back with fluted bone-tan muzzle, dark spiked shroud, 4 glowing golden pressure bladders & hoses
   *  - Egg Cocoon: glowing pulsing translucent golden-lime chrysalis egg wrapping the unit during metamorphosis
   */
  private buildSpitterRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    queenType: QueenType,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const scaleGroup = new THREE.Group();
    scaleGroup.scale.setScalar(1.16);
    bodyPivot.add(scaleGroup);

    const chassisGroup = new THREE.Group();
    scaleGroup.add(chassisGroup);

    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const fleshTubeMat = this.harvesterClayMat;
    const boneMat = this.mandibleMat;
    const darkMat = this.harvesterDarkCavityMat;
    const legMat = this.queenJointMat;

    const acidGlowMat = this.supportResinBaseMat.clone();
    acidGlowMat.color.setHex(0xeab308);
    acidGlowMat.emissive.setHex(0x84cc16);
    acidGlowMat.emissiveIntensity = 0.85;
    acidGlowMat.roughness = 0.16;
    acidGlowMat.clearcoat = 0.92;

    const muzzleFlashMat = new THREE.MeshBasicMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    shadow.scale.setScalar(20);
    selectionRing.scale.setScalar(22);

    const bodyY = 7.6;

    // 1. Spiked Armored Thorax + External Curved Flank Acid Feed Tubes
    const thorax = new THREE.Mesh(this.sphereGeo, armorMat);
    thorax.scale.set(6.4, 4.4, 5.2);
    thorax.position.set(0.6, bodyY + 0.4, 0);
    thorax.castShadow = castShadow;
    chassisGroup.add(thorax);

    for (let ti = 0; ti < 3; ti++) {
      const thPlate = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
      thPlate.scale.set(4.8 - ti * 0.4, 2.8, 5.2 - ti * 0.3);
      thPlate.position.set(3.2 - ti * 2.5, bodyY + 2.8, 0);
      thPlate.castShadow = castShadow;
      chassisGroup.add(thPlate);

      const sp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      sp.scale.set(1.0, 3.0, 1.0);
      sp.position.set(3.0 - ti * 2.5, bodyY + 5.6, 0);
      sp.rotation.z = 0.35;
      chassisGroup.add(sp);
    }

    // Twin external organic feed tubes looping along both flanks (matching top/profile views)
    for (const side of [-1, 1]) {
      const tube = new THREE.Mesh(this.cylGeo, fleshTubeMat);
      tube.scale.set(1.05, 11.5, 1.05);
      tube.rotation.z = Math.PI * 0.5;
      tube.position.set(-1.5, bodyY + 1.8, side * 5.2);
      chassisGroup.add(tube);
    }

    // 2. Spiked Beetle Head + Glowing Golden Eyes + Dripping Acid Jaw + Articulated Antennae
    const headPivot = new THREE.Group();
    headPivot.position.set(6.8, bodyY + 0.4, 0);
    chassisGroup.add(headPivot);

    const skull = new THREE.Mesh(this.sphereGeo, armorHiMat);
    skull.scale.set(4.6, 3.8, 4.4);
    skull.position.set(2.4, 0.2, 0);
    skull.castShadow = castShadow;
    headPivot.add(skull);

    for (const side of [-1, 1]) {
      const browSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      browSp.scale.set(0.9, 2.8, 0.9);
      browSp.position.set(1.2, 3.6, side * 2.0);
      browSp.rotation.z = 0.3;
      browSp.rotation.x = side * 0.32;
      headPivot.add(browSp);

      const eye = new THREE.Mesh(this.sphereGeo, acidGlowMat);
      eye.scale.set(1.55, 1.15, 1.0);
      eye.position.set(4.8, 0.9, side * 2.8);
      headPivot.add(eye);
    }

    const leftAntennaPivot = new THREE.Group();
    leftAntennaPivot.position.set(4.8, 2.4, -1.6);
    headPivot.add(leftAntennaPivot);
    const leftAnt = new THREE.Mesh(this.queenAntennaGeo, legMat);
    leftAnt.scale.set(0.45, 0.45, -0.45);
    leftAntennaPivot.add(leftAnt);

    const rightAntennaPivot = new THREE.Group();
    rightAntennaPivot.position.set(4.8, 2.4, 1.6);
    headPivot.add(rightAntennaPivot);
    const rightAnt = new THREE.Mesh(this.queenAntennaGeo, legMat);
    rightAnt.scale.set(0.45, 0.45, 0.45);
    rightAntennaPivot.add(rightAnt);

    // Mandibles + dripping viscous golden acid drool beneath Form 1 mouth
    mandibles.position.set(6.0, -1.0, 0);
    headPivot.add(mandibles);
    for (const side of [-1, 1]) {
      const jaw = new THREE.Mesh(this.queenMandibleGeo, boneMat);
      jaw.scale.set(0.68, 0.68, side < 0 ? -0.68 : 0.68);
      jaw.position.set(0.2, 0, side * 1.4);
      mandibles.add(jaw);
    }

    const baseDroolMesh = new THREE.Mesh(this.sphereGeo, acidGlowMat);
    baseDroolMesh.scale.set(1.2, 2.6, 1.2);
    baseDroolMesh.position.set(6.6, -3.2, 0);
    headPivot.add(baseDroolMesh);

    // Form 1 mouth spit flash
    const baseMuzzleFlash = new THREE.Mesh(this.sphereGeo, muzzleFlashMat);
    baseMuzzleFlash.scale.set(4.5, 3.6, 3.6);
    baseMuzzleFlash.position.set(9.2, -0.6, 0);
    baseMuzzleFlash.visible = false;
    headPivot.add(baseMuzzleFlash);

    // 3. FORM 1 (BASE SPITTER): Swollen Rear Gaster Studded with Bulging Golden-Amber Acid Sacs
    const baseGasterGroup = new THREE.Group();
    baseGasterGroup.position.set(-5.0, bodyY + 1.2, 0);
    chassisGroup.add(baseGasterGroup);

    const swollenGaster = new THREE.Mesh(this.gasterGeo, armorMat);
    swollenGaster.scale.set(9.6, 7.6, 7.8);
    swollenGaster.rotation.z = Math.PI * 0.5 - 0.14;
    swollenGaster.position.set(-6.4, 1.2, 0);
    swollenGaster.castShadow = castShadow;
    baseGasterGroup.add(swollenGaster);

    // Overlapping spiked dorsal armor ridge over the swollen acid gaster
    for (let gi = 0; gi < 4; gi++) {
      const ox = -2.2 - gi * 2.9;
      const gSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      gSp.scale.set(1.15, 3.4 - gi * 0.3, 1.15);
      gSp.position.set(ox, 8.6 - gi * 0.8, 0);
      gSp.rotation.z = 0.25 + gi * 0.1;
      baseGasterGroup.add(gSp);
    }

    // 6 prominent bulging glowing golden-amber acid sacs erupting along both sides & top of the Form 1 gaster!
    const baseSacSpecs: [number, number, number, number][] = [
      [-3.2, 2.2, 6.4, 4.1],
      [-3.2, 2.2, -6.4, 4.1],
      [-7.8, 1.6, 5.8, 3.6],
      [-7.8, 1.6, -5.8, 3.6],
      [-5.2, 6.0, 3.8, 3.1],
      [-5.2, 6.0, -3.8, 3.1],
    ];
    for (const [sx, sy, sz, sr] of baseSacSpecs) {
      const sac = new THREE.Mesh(this.sphereGeo, acidGlowMat);
      sac.scale.set(sr * 1.18, sr, sr * 0.92);
      sac.position.set(sx, sy, sz);
      baseGasterGroup.add(sac);
    }

    // 4. FORM 2 (HEAVY ARTILLERY SPITTER): Sleek Armored Gaster + Massive Dorsal Biological Acid Mortar Cannon!
    const heavyGasterGroup = new THREE.Group();
    heavyGasterGroup.position.set(-5.2, bodyY + 0.6, 0);
    heavyGasterGroup.visible = false;
    chassisGroup.add(heavyGasterGroup);

    const sleekGaster = new THREE.Mesh(this.gasterGeo, armorMat);
    sleekGaster.scale.set(8.6, 6.0, 6.2);
    sleekGaster.rotation.z = Math.PI * 0.5 - 0.16;
    sleekGaster.position.set(-5.8, -0.2, 0);
    sleekGaster.castShadow = castShadow;
    heavyGasterGroup.add(sleekGaster);

    for (let hi = 0; hi < 3; hi++) {
      const plate = new THREE.Mesh(this.ringGeo, armorHiMat);
      plate.scale.set(5.8 - hi * 0.8, 5.6 - hi * 0.8, 1.6);
      plate.rotation.y = Math.PI * 0.5;
      plate.position.set(-2.6 - hi * 2.8, -0.2 - hi * 0.2, 0);
      heavyGasterGroup.add(plate);
    }

    // Massive Dorsal Biological Acid Mortar Cannon mounted high over the thorax & back (matching 1798568986417_d3c0094a.jpg)
    const heavyCannonGroup = new THREE.Group();
    heavyCannonGroup.position.set(-1.5, bodyY + 6.2, 0);
    heavyCannonGroup.visible = false;
    chassisGroup.add(heavyCannonGroup);

    // Muscular organic pedestal mounting the cannon onto the back
    const mountNeck = new THREE.Mesh(this.cylGeo, fleshTubeMat);
    mountNeck.scale.set(3.8, 7.0, 4.2);
    mountNeck.position.set(-1.8, -1.5, 0);
    mountNeck.rotation.z = 0.24;
    mountNeck.castShadow = castShadow;
    heavyCannonGroup.add(mountNeck);

    // Recoiling dorsal mortar barrel assembly
    const cannonBarrelPivot = new THREE.Group();
    cannonBarrelPivot.position.set(0, 3.2, 0);
    heavyCannonGroup.add(cannonBarrelPivot);

    // Fluted bone-chitin organic mortar barrel extending dramatically forward (+X) above the head
    const barrelBody = new THREE.Mesh(this.cylGeo, boneMat);
    barrelBody.scale.set(4.3, 19.5, 4.3);
    barrelBody.rotation.z = Math.PI * 0.5;
    barrelBody.position.set(3.4, 0.5, 0);
    barrelBody.castShadow = castShadow;
    cannonBarrelPivot.add(barrelBody);

    // Flared organic wide mortar muzzle crown
    const muzzleFlare = new THREE.Mesh(this.ringGeo, boneMat);
    muzzleFlare.scale.set(5.1, 5.1, 3.8);
    muzzleFlare.rotation.y = Math.PI * 0.5;
    muzzleFlare.position.set(13.0, 0.6, 0);
    cannonBarrelPivot.add(muzzleFlare);

    // Deep dark bore glowing with bubbling molten acid inside
    const boreDark = new THREE.Mesh(this.cylGeo, darkMat);
    boreDark.scale.set(3.6, 2.2, 3.6);
    boreDark.rotation.z = Math.PI * 0.5;
    boreDark.position.set(12.8, 0.6, 0);
    cannonBarrelPivot.add(boreDark);

    const boreAcid = new THREE.Mesh(this.sphereGeo, acidGlowMat);
    boreAcid.scale.set(2.9, 2.9, 2.9);
    boreAcid.position.set(12.2, -0.2, 0);
    cannonBarrelPivot.add(boreAcid);

    // Dripping golden acid globule hanging from the heavy mortar lip
    const heavyDroolMesh = new THREE.Mesh(this.sphereGeo, acidGlowMat);
    heavyDroolMesh.scale.set(1.3, 3.2, 1.3);
    heavyDroolMesh.position.set(13.2, -3.2, 0);
    cannonBarrelPivot.add(heavyDroolMesh);

    // Curved serrated dark obsidian dorsal armor shroud arching over the mortar breech & spine
    for (let si = 0; si < 4; si++) {
      const shroudPlate = new THREE.Mesh(this.domeMoundGeo, si % 2 === 0 ? armorMat : armorHiMat);
      shroudPlate.scale.set(5.2 - si * 0.35, 3.8, 5.4 - si * 0.25);
      shroudPlate.position.set(4.2 - si * 3.4, 2.8 - si * 0.45, 0);
      shroudPlate.rotation.z = 0.20 + si * 0.08;
      shroudPlate.castShadow = castShadow;
      cannonBarrelPivot.add(shroudPlate);

      const shroudSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      shroudSp.scale.set(1.15, 4.0, 1.15);
      shroudSp.position.set(3.8 - si * 3.4, 6.4 - si * 0.4, 0);
      shroudSp.rotation.z = 0.45;
      cannonBarrelPivot.add(shroudSp);
    }

    // 4 large bulging glowing golden-amber pressurized acid bladders & feed-hoses flanking the mortar breech
    const heavyBladders: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const upperBladder = new THREE.Mesh(this.sphereGeo, acidGlowMat);
      upperBladder.scale.set(3.8, 4.0, 3.3);
      upperBladder.position.set(-4.6, -0.6, side * 5.6);
      cannonBarrelPivot.add(upperBladder);
      heavyBladders.push(upperBladder);

      const lowerBladder = new THREE.Mesh(this.sphereGeo, acidGlowMat);
      lowerBladder.scale.set(3.1, 3.3, 2.8);
      lowerBladder.position.set(-1.8, -4.0, side * 5.8);
      cannonBarrelPivot.add(lowerBladder);
      heavyBladders.push(lowerBladder);

      const feedPipe = new THREE.Mesh(this.cylGeo, bronzeMat);
      feedPipe.scale.set(0.95, 6.4, 0.95);
      feedPipe.position.set(-1.0, -1.6, side * 4.9);
      feedPipe.rotation.z = -0.55;
      cannonBarrelPivot.add(feedPipe);
    }

    // Heavy mortar muzzle blast flash
    const heavyMuzzleFlash = new THREE.Mesh(this.sphereGeo, muzzleFlashMat);
    heavyMuzzleFlash.scale.set(7.2, 5.8, 5.8);
    heavyMuzzleFlash.position.set(16.6, 0.6, 0);
    heavyMuzzleFlash.visible = false;
    cannonBarrelPivot.add(heavyMuzzleFlash);

    // 5. 6 Articulated Armored Beetle Legs (reparented under chassisGroup so legs kick back with Form 1 recoil!)
    chassisGroup.add(leftLegs, rightLegs);
    this.addArticulatedLegs(
      leftLegs,
      rightLegs,
      [-4.6, 0.6, 5.2],
      7.4,
      6.8,
      2.6,
      legMat,
      castShadow
    );

    // 6. INTEGRATED 3D MUTATION EGG COCOON ("animation d'amélioration comme un œuf")
    const cocoonGroup = new THREE.Group();
    cocoonGroup.visible = false;
    root.add(cocoonGroup);

    const cocoonMat = this.supportResinBaseMat.clone();
    cocoonMat.color.setHex(0xbef264);
    cocoonMat.emissive.setHex(0x4d7c0f);
    cocoonMat.emissiveIntensity = 0.65;
    cocoonMat.roughness = 0.16;
    cocoonMat.clearcoat = 0.96;

    const cocoonRingMat = new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hatchFlashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Organic dark-chitin & bronze nest base cradling the morphing egg
    const nestCup = new THREE.Mesh(this.ringGeo, armorMat);
    nestCup.rotation.x = Math.PI * 0.5;
    nestCup.scale.set(11.0, 11.0, 4.6);
    nestCup.position.y = 2.0;
    cocoonGroup.add(nestCup);

    const cocoonRingMesh = new THREE.Mesh(this.bldgSelGeo, cocoonRingMat);
    cocoonRingMesh.scale.set(20.5, 1, 20.5);
    cocoonRingMesh.position.y = 1.1;
    cocoonGroup.add(cocoonRingMesh);

    const cocoonPivot = new THREE.Group();
    cocoonPivot.position.y = 1.8;
    cocoonGroup.add(cocoonPivot);

    const eggShell = new THREE.Mesh(this.sphereGeo, cocoonMat);
    eggShell.scale.set(10.5, 14.8, 10.5);
    eggShell.position.y = 12.2;
    eggShell.castShadow = castShadow;
    cocoonPivot.add(eggShell);

    // Crisp dark forged-chitin chrysalis vein ribs wrapping the mutation egg
    for (let vi = 0; vi < 4; vi++) {
      const vein = new THREE.Mesh(this.ringGeo, armorMat);
      vein.scale.set(10.6, 14.6, 1.4);
      vein.position.y = 12.2;
      vein.rotation.y = (vi / 4) * Math.PI;
      vein.rotation.z = (vi % 2 === 0 ? 1 : -1) * 0.22;
      cocoonPivot.add(vein);
    }

    const embryoSilhouette = new THREE.Mesh(this.sphereGeo, darkMat);
    embryoSilhouette.scale.set(4.8, 6.8, 4.8);
    embryoSilhouette.position.set(0, 12.6, 0);
    cocoonPivot.add(embryoSilhouette);

    // Hatch burst aura mesh on root (stays visible briefly even after cocoon hides!)
    const hatchFlashMesh = new THREE.Mesh(this.sphereGeo, hatchFlashMat);
    hatchFlashMesh.scale.set(0.01, 0.01, 0.01);
    hatchFlashMesh.position.y = 13.0;
    hatchFlashMesh.visible = false;
    root.add(hatchFlashMesh);

    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      selectionRing,
      foodCarryMesh,
      spitterRig: {
        scaleGroup,
        chassisGroup,
        headPivot,
        leftAntennaPivot,
        rightAntennaPivot,
        baseGasterGroup,
        baseDroolMesh,
        heavyGasterGroup,
        heavyCannonGroup,
        cannonBarrelPivot,
        heavyDroolMesh,
        heavyBladders,
        acidGlowMat,
        baseMuzzleFlash,
        heavyMuzzleFlash,
        muzzleFlashMat,
        cocoonGroup,
        cocoonPivot,
        cocoonMat,
        cocoonRingMesh,
        cocoonRingMat,
        hatchFlashMesh,
        hatchFlashMat,
      },
      caste: 'spitter',
      queenType,
      teamColorKey: team,
      isCloaked,
    };
  }

  /**
   * Builds the 3D Spitter Hatchery 2x1 ("Bâtiment des Cracheurs 2x1") faithful to the 8-view turnaround sheet:
   *  - Elongated 2x1 footprint aligned cleanly along X (-52..+52 along X, -26..+26 along Z)
   *  - Front (+X) horned obsidian-slate dome crowned with a tall jagged toxic steam-vent chimney
   *    emitting animated acid fume puffs, glowing lime-green barred "angry eyes" clerestory,
   *    and fierce ant-head war gateway with snarling fangs & curved mandible legs over acid-slime ramps
   *  - Elongated rear (-X) segmented overlapping beetle-back dorsal armor cascade with glowing lime slits
   *  - 4 tall dark-caged glowing toxic lime-green acid vat bladders flanking both sides with curved drainage tubes
   *  - Incubating Acid Spitter Egg cradle beside the front entrance + 5-stage construction & forge rings
   */
  private buildSpitterDenHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    spitterDen: SpitterDenRigParts;
    pulseCore: THREE.Object3D;
  } {
    const acidMat = this.supportResinBaseMat.clone();
    acidMat.color.setHex(0xbef264);
    acidMat.emissive.setHex(0x65a30d);
    acidMat.emissiveIntensity = 0.85;
    acidMat.roughness = 0.16;
    acidMat.clearcoat = 0.94;

    const eyeMat = this.supportGrilleBaseMat.clone();
    eyeMat.color.setHex(0xd9f99d);
    eyeMat.emissive.setHex(0x84cc16);
    eyeMat.emissiveIntensity = 1.25;

    const eggMat = this.supportResinBaseMat.clone();
    eggMat.color.setHex(0xd9f99d);
    eggMat.emissive.setHex(0x65a30d);
    eggMat.emissiveIntensity = 0.72;
    eggMat.roughness = 0.18;
    eggMat.clearcoat = 0.92;

    const eggRingMat = new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hatchFlashMat = new THREE.MeshBasicMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0x84cc16,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0x65a30d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const goldMat = this.queenGoldMat;

    // -------------------------------------------------------------------------
    // STAGE 1: ELONGATED 2x1 CLAY-STONE PLINTH, HOODED ARCH DOORS & ACID SLIME RAMPS
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    root.add(foundationGroup);

    const frontPlinth = new THREE.Mesh(this.cylGeo, clayMat);
    frontPlinth.scale.set(22.5, 9.0, 22.5);
    frontPlinth.position.set(17.0, 4.5, 0);
    frontPlinth.castShadow = castShadow;
    frontPlinth.receiveShadow = true;
    foundationGroup.add(frontPlinth);

    const rearPlinth = new THREE.Mesh(this.boxGeo, clayMat);
    rearPlinth.scale.set(52.0, 9.0, 38.0);
    rearPlinth.position.set(-14.0, 4.5, 0);
    rearPlinth.castShadow = castShadow;
    rearPlinth.receiveShadow = true;
    foundationGroup.add(rearPlinth);

    const tailCap = new THREE.Mesh(this.cylGeo, clayMat);
    tailCap.scale.set(19.0, 9.0, 19.0);
    tailCap.position.set(-37.0, 4.5, 0);
    tailCap.castShadow = castShadow;
    foundationGroup.add(tailCap);

    // Side & rear hooded tunnel portals oozing toxic lime-green acid puddles down stepped ramps
    const sidePortals: [number, number, number][] = [
      [17.0, 21.0, 0],
      [17.0, -21.0, Math.PI],
      [-10.0, 20.0, 0],
      [-10.0, -20.0, Math.PI],
      [-45.0, 0, -Math.PI * 0.5],
    ];
    for (const [px, pz, rotY] of sidePortals) {
      const pg = new THREE.Group();
      pg.position.set(px, 0, pz);
      pg.rotation.y = rotY;
      foundationGroup.add(pg);

      const hood = new THREE.Mesh(this.cylGeo, armorMat);
      hood.scale.set(5.8, 6.0, 5.8);
      hood.rotation.x = Math.PI * 0.5;
      hood.position.set(0, 5.2, 0);
      hood.castShadow = castShadow;
      pg.add(hood);

      const cavity = new THREE.Mesh(this.cylGeo, darkMat);
      cavity.scale.set(4.1, 1.4, 4.1);
      cavity.rotation.x = Math.PI * 0.5;
      cavity.position.set(0, 4.8, 2.8);
      pg.add(cavity);

      const slimeRamp = new THREE.Mesh(this.boxGeo, acidMat);
      slimeRamp.scale.set(5.0, 0.85, 6.2);
      slimeRamp.position.set(0, 0.9, 5.2);
      slimeRamp.rotation.x = 0.16;
      pg.add(slimeRamp);
    }

    // -------------------------------------------------------------------------
    // STAGE 2: SCULPTED BODY DRUM & GLOWING LIME-GREEN BARRED CLERESTORY EYES
    // -------------------------------------------------------------------------
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const frontDrum = new THREE.Mesh(this.cylGeo, clayMat);
    frontDrum.scale.set(17.8, 13.0, 17.8);
    frontDrum.position.set(17.0, 14.5, 0);
    frontDrum.castShadow = castShadow;
    bodyGroup.add(frontDrum);

    // Glowing toxic lime-green front "angry eyes" clerestory band + dark roof deck cap (so mid-construction never shows a flat white-yellow disk)
    const eyeBand = new THREE.Mesh(this.cylGeo, eyeMat);
    eyeBand.scale.set(18.2, 5.2, 18.2);
    eyeBand.position.set(17.0, 20.6, 0);
    bodyGroup.add(eyeBand);

    const frontDrumCap = new THREE.Mesh(this.cylGeo, armorMat);
    frontDrumCap.scale.set(18.5, 1.4, 18.5);
    frontDrumCap.position.set(17.0, 23.4, 0);
    bodyGroup.add(frontDrumCap);

    for (let bi = 0; bi < 18; bi++) {
      const ba = (bi / 18) * Math.PI * 2;
      const bar = new THREE.Mesh(this.boxGeo, armorMat);
      bar.scale.set(0.75, 5.6, 1.35);
      bar.position.set(17.0 + Math.cos(ba) * 18.4, 20.6, Math.sin(ba) * 18.4);
      bar.rotation.y = -ba;
      bodyGroup.add(bar);
    }

    // Slanted dark angry brow ledges over front (+X) lime-green eyes
    for (const side of [-1, 1]) {
      const browLedge = new THREE.Mesh(this.boxGeo, armorHiMat);
      browLedge.scale.set(3.4, 2.2, 8.6);
      browLedge.position.set(34.6, 23.0, side * 5.0);
      browLedge.rotation.x = side * -0.26;
      browLedge.rotation.y = side * 0.22;
      bodyGroup.add(browLedge);
    }

    // Elongated rear clay hall with glowing lime-green side clerestory bands
    const rearHall = new THREE.Mesh(this.boxGeo, clayMat);
    rearHall.scale.set(42.0, 14.0, 26.0);
    rearHall.position.set(-14.0, 14.5, 0);
    rearHall.castShadow = castShadow;
    bodyGroup.add(rearHall);

    for (const side of [-1, 1]) {
      const sideGlow = new THREE.Mesh(this.boxGeo, eyeMat);
      sideGlow.scale.set(36.0, 4.4, 1.4);
      sideGlow.position.set(-14.0, 18.2, side * 13.0);
      bodyGroup.add(sideGlow);

      for (let gi = 0; gi < 9; gi++) {
        const gBar = new THREE.Mesh(this.boxGeo, armorMat);
        gBar.scale.set(0.95, 5.0, 1.9);
        gBar.position.set(-30.0 + gi * 4.0, 18.2, side * 13.3);
        bodyGroup.add(gBar);
      }
    }

    // -------------------------------------------------------------------------
    // STAGE 3: 4 FLANKING CAGED TOXIC LIME-GREEN ACID VAT BLADDERS & PIPES
    // -------------------------------------------------------------------------
    const vatsGroup = new THREE.Group();
    root.add(vatsGroup);

    const vatSpecs: [number, number, number][] = [
      [2.0, 21.5, 1.0],
      [2.0, -21.5, -1.0],
      [-26.0, 19.5, 1.0],
      [-26.0, -19.5, -1.0],
    ];
    const vatList: THREE.Group[] = [];
    for (const [vx, vz, side] of vatSpecs) {
      const vp = new THREE.Group();
      vp.position.set(vx, 10.5, vz);
      vatsGroup.add(vp);

      const bladder = new THREE.Mesh(this.sphereGeo, acidMat);
      bladder.scale.set(6.4, 9.2, 6.4);
      bladder.castShadow = castShadow;
      vp.add(bladder);

      // Dark obsidian spiked cap & vertical rib cage gripping each acid vat
      const cap = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
      cap.scale.set(6.6, 4.6, 6.6);
      cap.position.y = 7.4;
      vp.add(cap);

      const capSp = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      capSp.scale.set(1.3, 4.2, 1.3);
      capSp.position.y = 12.8;
      vp.add(capSp);

      for (let ri = 0; ri < 3; ri++) {
        const rib = new THREE.Mesh(this.ringGeo, armorMat);
        rib.scale.set(6.55, 9.1, 1.2);
        rib.rotation.y = (ri / 3) * Math.PI;
        vp.add(rib);
      }

      // Curved green acid drainage pipe looping down into ground
      const drainPipe = new THREE.Mesh(this.cylGeo, acidMat);
      drainPipe.scale.set(1.05, 8.5, 1.05);
      drainPipe.position.set(0, -6.5, side * 5.2);
      drainPipe.rotation.x = side * -0.45;
      vp.add(drainPipe);

      vatList.push(vp);
    }
    const vatPivots = vatList as [THREE.Group, THREE.Group, THREE.Group, THREE.Group];

    // -------------------------------------------------------------------------
    // STAGE 4: FRONT HORNED TOXIC CHIMNEY DOME + ELONGATED BEETLE-BACK CASCADE
    // -------------------------------------------------------------------------
    const domeGroup = new THREE.Group();
    domeGroup.position.set(17.0, 22.0, 0);
    root.add(domeGroup);

    const frontDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
    frontDome.scale.set(19.0, 15.5, 19.0);
    frontDome.castShadow = castShadow;
    domeGroup.add(frontDome);

    const domeRim = new THREE.Mesh(this.ringGeo, armorHiMat);
    domeRim.rotation.x = Math.PI * 0.5;
    domeRim.scale.set(18.8, 18.8, 3.0);
    domeRim.position.y = 1.2;
    domeGroup.add(domeRim);

    // 8 curved war horns around the front dome
    for (let hi = 0; hi < 8; hi++) {
      const ha = (hi / 8) * Math.PI * 2 + Math.PI / 8;
      const horn = new THREE.Mesh(this.spikeGeo, Math.cos(ha) > 0.2 ? this.mandibleMat : bronzeMat);
      horn.scale.set(2.3, 10.6, 2.3);
      horn.position.set(Math.cos(ha) * 15.6, 9.2, Math.sin(ha) * 15.6);
      horn.rotation.z = -Math.cos(ha) * 0.55;
      horn.rotation.x = Math.sin(ha) * 0.55;
      horn.castShadow = castShadow;
      domeGroup.add(horn);
    }

    // Tall jagged toxic steam-vent chimney crown rising from dome apex!
    const chimneyShaft = new THREE.Mesh(this.cylGeo, armorHiMat);
    chimneyShaft.scale.set(5.4, 10.5, 5.4);
    chimneyShaft.position.y = 18.2;
    chimneyShaft.castShadow = castShadow;
    domeGroup.add(chimneyShaft);

    const chimneyAcidPool = new THREE.Mesh(this.cylGeo, acidMat);
    chimneyAcidPool.scale.set(4.1, 1.4, 4.1);
    chimneyAcidPool.position.y = 23.2;
    domeGroup.add(chimneyAcidPool);

    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const prong = new THREE.Mesh(this.spikeGeo, armorHiMat);
      prong.scale.set(1.5, 5.6, 1.5);
      prong.position.set(Math.cos(ca) * 5.0, 24.4, Math.sin(ca) * 5.0);
      prong.rotation.z = -Math.cos(ca) * 0.22;
      prong.rotation.x = Math.sin(ca) * 0.22;
      domeGroup.add(prong);
    }

    // 2 animated rising toxic green steam puffs
    const makeSteam = (): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbef264,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      mesh.scale.set(4.2, 3.4, 4.2);
      mesh.position.set(0, 25.0, 0);
      domeGroup.add(mesh);
      return { mesh, mat };
    };
    const steamA = makeSteam();
    const steamB = makeSteam();

    // Elongated overlapping rear segmented beetle-back armor cascade (-X)
    const rearBackGroup = new THREE.Group();
    rearBackGroup.position.set(-14.0, 20.5, 0);
    root.add(rearBackGroup);

    for (let ri = 0; ri < 5; ri++) {
      const plate = new THREE.Mesh(this.domeMoundGeo, ri % 2 === 0 ? armorMat : armorHiMat);
      const pw = 16.5 - ri * 1.45;
      plate.scale.set(11.0, 12.2 - ri * 1.2, pw);
      plate.position.set(14.0 - ri * 9.5, 3.2 - ri * 1.8, 0);
      plate.rotation.z = 0.16 + ri * 0.08;
      plate.castShadow = castShadow;
      rearBackGroup.add(plate);

      const spine = new THREE.Mesh(this.spikeGeo, bronzeMat);
      spine.scale.set(1.5, 4.6, 1.5);
      spine.position.set(14.0 - ri * 9.5, 14.5 - ri * 2.5, 0);
      spine.rotation.z = 0.42;
      rearBackGroup.add(spine);
    }

    // -------------------------------------------------------------------------
    // STAGE 5: FIERCE FRONT ANT-HEAD WAR GATEWAY (+X) & ACID SLIME ENTRY RAMP
    // -------------------------------------------------------------------------
    const portalGroup = new THREE.Group();
    portalGroup.position.set(34.0, 0, 0);
    root.add(portalGroup);

    const gateTunnel = new THREE.Mesh(this.cylGeo, armorMat);
    gateTunnel.scale.set(8.6, 9.2, 8.6);
    gateTunnel.rotation.z = Math.PI * 0.5;
    gateTunnel.position.set(3.0, 7.2, 0);
    gateTunnel.castShadow = castShadow;
    portalGroup.add(gateTunnel);

    const gateCavity = new THREE.Mesh(this.cylGeo, darkMat);
    gateCavity.scale.set(6.2, 2.0, 6.2);
    gateCavity.rotation.z = Math.PI * 0.5;
    gateCavity.position.set(7.4, 6.6, 0);
    portalGroup.add(gateCavity);

    const frontSlimeRamp = new THREE.Mesh(this.boxGeo, acidMat);
    frontSlimeRamp.scale.set(9.5, 0.9, 7.2);
    frontSlimeRamp.position.set(10.5, 0.95, 0);
    frontSlimeRamp.rotation.z = -0.14;
    portalGroup.add(frontSlimeRamp);

    const browPivot = new THREE.Group();
    browPivot.position.set(4.5, 12.2, 0);
    portalGroup.add(browPivot);

    const snoutShell = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    snoutShell.scale.set(8.4, 6.2, 9.0);
    snoutShell.position.set(1.4, -0.6, 0);
    snoutShell.castShadow = castShadow;
    browPivot.add(snoutShell);

    for (const fz of [-3.4, -1.2, 1.2, 3.4]) {
      const fang = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      fang.scale.set(1.0, Math.abs(fz) > 2 ? 4.2 : 3.0, 1.0);
      fang.position.set(5.8, -2.2, fz);
      fang.rotation.x = Math.PI;
      browPivot.add(fang);
    }

    const buildFrontLeg = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(5.0, 10.2, side * 6.8);
      portalGroup.add(pivot);

      const upper = new THREE.Mesh(this.cylGeo, armorHiMat);
      upper.scale.set(2.5, 9.2, 2.5);
      upper.position.set(3.2, -2.8, side * 2.8);
      upper.rotation.x = side * -0.52;
      upper.rotation.z = -0.45;
      upper.castShadow = castShadow;
      pivot.add(upper);

      const blade = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      blade.scale.set(2.1, 10.6, 2.1);
      blade.position.set(8.4, -8.8, side * 5.2);
      blade.rotation.z = Math.PI + 0.55;
      blade.rotation.x = side * -0.22;
      blade.castShadow = castShadow;
      pivot.add(blade);
      return pivot;
    };
    const leftMandiblePivot = buildFrontLeg(-1);
    const rightMandiblePivot = buildFrontLeg(1);

    // -------------------------------------------------------------------------
    // INCUBATING ACID SPITTER EGG CRADLE RIGHT BESIDE THE FRONT ENTRANCE
    // -------------------------------------------------------------------------
    const eggCradleGroup = new THREE.Group();
    eggCradleGroup.position.set(36.0, 0, 18.5);
    eggCradleGroup.visible = false;
    root.add(eggCradleGroup);

    const cradleCup = new THREE.Mesh(this.ringGeo, armorMat);
    cradleCup.rotation.x = Math.PI * 0.5;
    cradleCup.scale.set(6.8, 6.8, 3.6);
    cradleCup.position.y = 1.6;
    eggCradleGroup.add(cradleCup);

    const eggRingMesh = new THREE.Mesh(this.bldgSelGeo, eggRingMat);
    eggRingMesh.scale.set(11.8, 1, 11.8);
    eggRingMesh.position.y = 1.05;
    eggCradleGroup.add(eggRingMesh);

    const eggPivot = new THREE.Group();
    eggPivot.position.y = 1.4;
    eggCradleGroup.add(eggPivot);

    const eggShell = new THREE.Mesh(this.sphereGeo, eggMat);
    eggShell.scale.set(5.4, 7.6, 5.4);
    eggShell.position.y = 6.2;
    eggShell.castShadow = castShadow;
    eggPivot.add(eggShell);

    for (let vi = 0; vi < 3; vi++) {
      const vein = new THREE.Mesh(this.ringGeo, armorMat);
      vein.scale.set(5.55, 7.55, 1.25);
      vein.position.y = 6.2;
      vein.rotation.y = (vi / 3) * Math.PI;
      vein.rotation.z = (vi - 1) * 0.25;
      eggPivot.add(vein);
    }

    const hatchFlashMesh = new THREE.Mesh(this.sphereGeo, hatchFlashMat);
    hatchFlashMesh.scale.set(9.5, 10.5, 9.5);
    hatchFlashMesh.position.y = 7.0;
    hatchFlashMesh.visible = false;
    eggCradleGroup.add(hatchFlashMesh);

    // -------------------------------------------------------------------------
    // UPGRADING FORGE RINGS & 5-STAGE CONSTRUCTION RINGS (2x1 SCALED, CRISP XZ)
    // -------------------------------------------------------------------------
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    const upgradeRingA = new THREE.Group();
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(46.0, 1, 27.0);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingB.scale.set(36.0, 1, 22.0);
    upgradeRingB.position.y = 24.0;
    upgradeGroup.add(upgradeRingB);

    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(this.crystalGeo, goldMat);
      gem.scale.set(2.2, 3.6, 2.2);
      gem.position.set(Math.cos(ua) * 46.0, 0, Math.sin(ua) * 27.0);
      upgradeRingA.add(gem);
    }

    const constructRing = new THREE.Mesh(this.bldgSelGeo, constructRingMat);
    constructRing.scale.set(48.0, 1, 28.0);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(50.0, 1, 30.0);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      spitterDen: {
        foundationGroup,
        bodyGroup,
        vatsGroup,
        vatPivots,
        domeGroup,
        rearBackGroup,
        portalGroup,
        browPivot,
        leftMandiblePivot,
        rightMandiblePivot,
        steamPuffs: [steamA.mesh, steamB.mesh],
        steamMats: [steamA.mat, steamB.mat],
        acidMat,
        eyeMat,
        eggCradleGroup,
        eggPivot,
        eggMat,
        eggRingMesh,
        eggRingMat,
        hatchFlashMesh,
        hatchFlashMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: domeGroup,
    };
  }

  /**
   * Builds the bespoke 3D Mucus Diffuser ("Bâtiment Diffuseur de Mucus", 1x1) matching 1798412505134_9f5d7210.jpg:
   *  - Conical dark-slate volcanic armored spire crowned with a jagged central chimney emitting cream-gold vapor
   *  - 6 angled dark iron radial spray nozzles jetting animated mist puffs & dripping viscous golden mucus
   *  - 6 glowing translucent golden-amber pressurized mucus vats wrapped in ribbed organic hoses around the base
   *  - Fierce front ant-head gateway with fangs + 5 radial spiked dark-armor drainage arches oozing golden mucus puddles
   */
  private buildMucusDiffuserHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    mucusDiffuser: MucusDiffuserRigParts;
    pulseCore: THREE.Object3D;
  } {
    const mucusMat = this.supportResinBaseMat.clone();
    mucusMat.color.setHex(0xfacc15);
    mucusMat.emissive.setHex(0xa16207);
    mucusMat.emissiveIntensity = 0.92;
    mucusMat.roughness = 0.14;
    mucusMat.clearcoat = 0.98;

    const auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xeab308,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xca8a04,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;

    // Orient front ant-head gateway (+X local) toward +Z (south, directly facing the RTS camera)
    const orientGroup = new THREE.Group();
    orientGroup.rotation.y = -Math.PI * 0.5;
    root.add(orientGroup);

    // STAGE 1: Radial clay plinth + 5 spiked armored drainage arches oozing golden mucus puddles
    const foundationGroup = new THREE.Group();
    orientGroup.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(22.5, 8.5, 22.5);
    plinth.position.y = 4.25;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const coreBody = new THREE.Mesh(this.cylGeo, clayMat);
    coreBody.scale.set(16.2, 16.0, 16.2);
    coreBody.position.y = 14.0;
    coreBody.castShadow = castShadow;
    foundationGroup.add(coreBody);

    // 5 radial spiked dark-armor arched mucus drains (front 0° reserved for the ant-head gate)
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dg = new THREE.Group();
      dg.position.set(Math.cos(a) * 18.8, 0, Math.sin(a) * 18.8);
      dg.rotation.y = -a;
      foundationGroup.add(dg);

      const arch = new THREE.Mesh(this.cylGeo, armorMat);
      arch.scale.set(6.4, 7.6, 6.4);
      arch.rotation.z = Math.PI * 0.5;
      arch.position.set(1.2, 5.2, 0);
      arch.castShadow = castShadow;
      dg.add(arch);

      const spike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      spike.scale.set(1.2, 4.2, 1.2);
      spike.position.set(1.5, 11.4, 0);
      dg.add(spike);

      const hole = new THREE.Mesh(this.cylGeo, darkMat);
      hole.scale.set(4.2, 1.4, 4.2);
      hole.rotation.z = Math.PI * 0.5;
      hole.position.set(4.8, 4.8, 0);
      dg.add(hole);

      const oozePool = new THREE.Mesh(this.domeMoundGeo, mucusMat);
      oozePool.scale.set(5.4, 1.2, 4.8);
      oozePool.position.set(6.6, 0.35, 0);
      dg.add(oozePool);
    }

    // STAGE 2: 6 glowing golden-amber pressurized mucus vats + ribbed organic feed hoses
    const vatsGroup = new THREE.Group();
    orientGroup.add(vatsGroup);

    const vatPivots: THREE.Group[] = [];
    for (let vi = 0; vi < 6; vi++) {
      const a = (vi / 6) * Math.PI * 2 + Math.PI / 6;
      const vp = new THREE.Group();
      vp.position.set(Math.cos(a) * 16.4, 13.8, Math.sin(a) * 16.4);
      vatsGroup.add(vp);

      const vat = new THREE.Mesh(this.sphereGeo, mucusMat);
      vat.scale.set(5.6, 7.2, 5.6);
      vat.castShadow = castShadow;
      vp.add(vat);

      // Ribbed hose looping up from vat top into the upper nozzle dome
      const hose = new THREE.Mesh(this.cylGeo, bronzeMat);
      hose.scale.set(1.6, 9.6, 1.6);
      hose.position.set(-Math.cos(a) * 2.2, 6.4, -Math.sin(a) * 2.2);
      hose.rotation.z = Math.cos(a) * 0.42;
      hose.rotation.x = -Math.sin(a) * 0.42;
      vp.add(hose);

      vatPivots.push(vp);
    }

    // STAGE 3: Conical armored volcanic upper dome + jagged central chimney crown
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 20.5;
    orientGroup.add(domeGroup);

    const volcanoDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
    volcanoDome.scale.set(16.8, 17.5, 16.8);
    volcanoDome.castShadow = castShadow;
    domeGroup.add(volcanoDome);

    const collar = new THREE.Mesh(this.ringGeo, armorHiMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.scale.set(16.2, 16.2, 2.4);
    collar.position.y = 1.4;
    domeGroup.add(collar);

    // Jagged central chimney crown dripping golden mucus
    const chimney = new THREE.Mesh(this.cylGeo, armorHiMat);
    chimney.scale.set(5.8, 11.0, 5.8);
    chimney.position.y = 19.2;
    chimney.castShadow = castShadow;
    domeGroup.add(chimney);

    const chimneyPool = new THREE.Mesh(this.cylGeo, mucusMat);
    chimneyPool.scale.set(4.5, 1.4, 4.5);
    chimneyPool.position.y = 24.4;
    domeGroup.add(chimneyPool);

    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const prong = new THREE.Mesh(this.spikeGeo, bronzeMat);
      prong.scale.set(1.4, 5.4, 1.4);
      prong.position.set(Math.cos(ca) * 5.2, 25.4, Math.sin(ca) * 5.2);
      prong.rotation.z = -Math.cos(ca) * 0.18;
      prong.rotation.x = Math.sin(ca) * 0.18;
      domeGroup.add(prong);

      // Spiked iron armor ridge horns halfway up the volcanic cone
      const midSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
      midSp.scale.set(1.5, 5.2, 1.5);
      midSp.position.set(Math.cos(ca + 0.5) * 11.2, 13.8, Math.sin(ca + 0.5) * 11.2);
      midSp.rotation.z = -Math.cos(ca + 0.5) * 0.42;
      midSp.rotation.x = Math.sin(ca + 0.5) * 0.42;
      domeGroup.add(midSp);
    }

    const crownSteamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const crownSteamMesh = new THREE.Mesh(this.sphereGeo, crownSteamMat);
    crownSteamMesh.scale.set(4.2, 3.4, 4.2);
    crownSteamMesh.position.y = 26.0;
    domeGroup.add(crownSteamMesh);

    // STAGE 4: 6 angled dark-iron radial spray nozzles with dripping mucus & animated mist puffs!
    const nozzlesGroup = new THREE.Group();
    nozzlesGroup.position.y = 29.5;
    orientGroup.add(nozzlesGroup);

    const droolMeshes: THREE.Mesh[] = [];
    const nozzlePuffs: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; angle: number; slot: 0 | 1 }[] = [];

    for (let ni = 0; ni < 6; ni++) {
      const a = (ni / 6) * Math.PI * 2;
      const ng = new THREE.Group();
      ng.rotation.y = -a;
      nozzlesGroup.add(ng);

      const barrel = new THREE.Mesh(this.cylGeo, armorHiMat);
      barrel.scale.set(2.4, 11.5, 2.4);
      barrel.position.set(13.5, 1.8, 0);
      barrel.rotation.z = -1.24; // angled slightly upward like volcanic spray pipes
      barrel.castShadow = castShadow;
      ng.add(barrel);

      const rim = new THREE.Mesh(this.ringGeo, armorMat);
      rim.rotation.y = Math.PI * 0.5;
      rim.scale.set(2.6, 2.6, 1.6);
      rim.position.set(18.6, 3.4, 0);
      ng.add(rim);

      const boreGlow = new THREE.Mesh(this.sphereGeo, mucusMat);
      boreGlow.scale.set(1.7, 1.7, 1.7);
      boreGlow.position.set(18.4, 3.3, 0);
      ng.add(boreGlow);

      const drool = new THREE.Mesh(this.sphereGeo, mucusMat);
      drool.scale.set(0.95, 2.8, 0.95);
      drool.position.set(18.8, 0.4, 0);
      ng.add(drool);
      droolMeshes.push(drool);

      // Animated mist vapor puff jetting out from each spray nozzle
      const puffMat = new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const puffMesh = new THREE.Mesh(this.sphereGeo, puffMat);
      puffMesh.scale.set(3.2, 2.6, 3.2);
      puffMesh.position.set(20.0, 4.0, 0);
      ng.add(puffMesh);
      nozzlePuffs.push({ mesh: puffMesh, mat: puffMat, angle: a, slot: (ni % 2) as 0 | 1 });
    }

    // STAGE 5: Fierce Front Ant-Head War Gateway (+X) with snarling fangs & mucus ramp
    const portalGroup = new THREE.Group();
    portalGroup.position.set(19.5, 0, 0);
    orientGroup.add(portalGroup);

    const gateArch = new THREE.Mesh(this.cylGeo, armorHiMat);
    gateArch.scale.set(7.4, 8.2, 7.4);
    gateArch.rotation.z = Math.PI * 0.5;
    gateArch.position.set(1.8, 6.2, 0);
    gateArch.castShadow = castShadow;
    portalGroup.add(gateArch);

    const gateCavity = new THREE.Mesh(this.cylGeo, darkMat);
    gateCavity.scale.set(5.2, 1.8, 5.2);
    gateCavity.rotation.z = Math.PI * 0.5;
    gateCavity.position.set(5.6, 5.6, 0);
    portalGroup.add(gateCavity);

    const snout = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    snout.scale.set(7.2, 5.2, 7.8);
    snout.position.set(1.5, 10.2, 0);
    portalGroup.add(snout);

    for (const fz of [-2.8, -1.0, 1.0, 2.8]) {
      const fang = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      fang.scale.set(0.95, Math.abs(fz) > 2 ? 3.8 : 2.6, 0.95);
      fang.position.set(5.4, 8.8, fz);
      fang.rotation.x = Math.PI;
      portalGroup.add(fang);
    }

    const frontMucusRamp = new THREE.Mesh(this.boxGeo, mucusMat);
    frontMucusRamp.scale.set(7.6, 0.85, 6.2);
    frontMucusRamp.position.set(7.6, 0.7, 0);
    frontMucusRamp.rotation.z = -0.14;
    portalGroup.add(frontMucusRamp);

    // Crisp XZ Bio-Mucus Diffusion Aura Ring & Construction Rings
    const auraRing = new THREE.Mesh(this.bldgSelGeo, auraRingMat);
    auraRing.scale.set(28.0, 1, 28.0);
    auraRing.position.y = 0.75;
    auraRing.visible = false;
    root.add(auraRing);

    const constructRing = new THREE.Mesh(this.bldgSelGeo, constructRingMat);
    constructRing.scale.set(28.0, 1, 28.0);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(30.0, 1, 30.0);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      mucusDiffuser: {
        foundationGroup,
        vatsGroup,
        vatPivots,
        domeGroup,
        nozzlesGroup,
        portalGroup,
        droolMeshes,
        nozzlePuffs,
        crownSteamMesh,
        crownSteamMat,
        mucusMat,
        auraRing,
        auraRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: domeGroup,
    };
  }

  /**
   * Builds the colossal 3D Titan Fortress 2x2 ("Bâtiment des Titans 2x2") matching 1798626339815_51eb55ff.jpg:
   *  - Monumental 2x2 fortified clay-stone citadel plinth with stepped front & flank ramps
   *  - 4 Corner Fortified Molten Bastions: front two spiked crenellated battlements with glowing molten cauldrons,
   *    rear two dark-caged bulging golden-amber molten egg/resin bulbs glowing intensely from all views
   *  - Carved inner citadel drum with glowing golden-amber barred "angry eyes" clerestory + dark iron roof cap
   *  - Massive spiked obsidian war dome crowned with a towering jagged central furnace crown chimney,
   *    4 huge sweeping war horns, rising molten ember plumes, and cascading rear beetle-back armor plates
   *  - Fierce giant front ant-head war gateway (+X) with articulated curved mandible legs & incubating Titan orb
   */
  private buildTitanChamberHierarchy(
    root: THREE.Group,
    queenType: QueenType,
    castShadow: boolean
  ): {
    titanChamber: TitanChamberRigParts;
    pulseCore: THREE.Object3D;
  } {
    const isFire = queenType === 'fire';
    const furnaceMat = this.supportResinBaseMat.clone();
    furnaceMat.color.setHex(isFire ? 0xfb923c : 0xfbbf24);
    furnaceMat.emissive.setHex(isFire ? 0xea580c : 0xd97706);
    furnaceMat.emissiveIntensity = 1.05;
    furnaceMat.roughness = 0.16;
    furnaceMat.clearcoat = 0.94;

    const eyeMat = this.supportGrilleBaseMat.clone();
    eyeMat.color.setHex(isFire ? 0xfed7aa : 0xfef08a);
    eyeMat.emissive.setHex(isFire ? 0xf97316 : 0xf59e0b);
    eyeMat.emissiveIntensity = 1.25;

    const incubationRingMat = new THREE.MeshBasicMaterial({
      color: isFire ? 0xf97316 : 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hatchFlashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = isFire
      ? this.getChitinMaterial(0x2d1714, 0.24, 0.45, 0x3f1008)
      : this.harvesterArmorMat;
    const armorHiMat = isFire
      ? this.getChitinMaterial(0x522119, 0.22, 0.56, 0x5c190a)
      : this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;
    const goldMat = this.queenGoldMat;

    // Orient colossal front ant-head war gateway & angry eyes (+X local) toward +Z (directly facing the RTS camera!)
    const orientGroup = new THREE.Group();
    orientGroup.rotation.y = -Math.PI * 0.5;
    root.add(orientGroup);

    // -------------------------------------------------------------------------
    // STAGE 1: MONUMENTAL 2x2 CITADEL PLINTH & RADIAL ARCHED RAMP GATEWAYS
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    orientGroup.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(44.0, 12.5, 44.0);
    plinth.position.y = 6.25;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const baseTrim = new THREE.Mesh(this.ringGeo, armorMat);
    baseTrim.rotation.x = Math.PI * 0.5;
    baseTrim.scale.set(44.2, 44.2, 3.2);
    baseTrim.position.y = 2.0;
    foundationGroup.add(baseTrim);

    // 3 secondary arched tunnel entries (Left, Right, Rear) with stepped stone ramps
    for (const a of [Math.PI * 0.5, -Math.PI * 0.5, Math.PI]) {
      const ag = new THREE.Group();
      ag.position.set(Math.cos(a) * 39.0, 0, Math.sin(a) * 39.0);
      ag.rotation.y = -a;
      foundationGroup.add(ag);

      const hood = new THREE.Mesh(this.cylGeo, armorMat);
      hood.scale.set(9.2, 10.5, 9.2);
      hood.rotation.z = Math.PI * 0.5;
      hood.position.set(1.5, 7.6, 0);
      hood.castShadow = castShadow;
      ag.add(hood);

      const cav = new THREE.Mesh(this.cylGeo, darkMat);
      cav.scale.set(6.5, 2.0, 6.5);
      cav.rotation.z = Math.PI * 0.5;
      cav.position.set(6.4, 7.0, 0);
      ag.add(cav);

      const ramp = new THREE.Mesh(this.boxGeo, clayMat);
      ramp.scale.set(10.5, 2.0, 10.5);
      ramp.position.set(10.5, 1.4, 0);
      ramp.rotation.z = -0.22;
      ag.add(ramp);
    }

    // -------------------------------------------------------------------------
    // STAGE 2: 4 CORNER FORTIFIED MOLTEN CRUCIBLE BASTIONS (MATCHING TOP VIEW!)
    // -------------------------------------------------------------------------
    const bastionsGroup = new THREE.Group();
    orientGroup.add(bastionsGroup);

    const cornerSpecs: [number, number, boolean][] = [
      [27.5, 29.5, true],   // Front-right crenellated cauldron bastion
      [27.5, -29.5, true],  // Front-left crenellated cauldron bastion
      [-28.5, 28.5, false], // Rear-right caged molten amber bulb bastion
      [-28.5, -28.5, false],// Rear-left caged molten amber bulb bastion
    ];
    const crucibleList: THREE.Group[] = [];

    for (const [cx, cz, isFrontTower] of cornerSpecs) {
      const bg = new THREE.Group();
      bg.position.set(cx, 0, cz);
      bastionsGroup.add(bg);

      if (isFrontTower) {
        // Fortified cylindrical battlement tower with spiked crenellations & glowing molten cauldron
        const tower = new THREE.Mesh(this.cylGeo, clayMat);
        tower.scale.set(11.8, 22.0, 11.8);
        tower.position.y = 11.0;
        tower.castShadow = castShadow;
        bg.add(tower);

        const rim = new THREE.Mesh(this.ringGeo, armorHiMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.scale.set(11.8, 11.8, 2.4);
        rim.position.y = 21.6;
        bg.add(rim);

        for (let si = 0; si < 6; si++) {
          const sa = (si / 6) * Math.PI * 2;
          const sp = new THREE.Mesh(this.spikeGeo, armorHiMat);
          sp.scale.set(1.5, 5.2, 1.5);
          sp.position.set(Math.cos(sa) * 11.2, 24.4, Math.sin(sa) * 11.2);
          bg.add(sp);
        }

        const cruciblePivot = new THREE.Group();
        cruciblePivot.position.y = 21.8;
        bg.add(cruciblePivot);

        const cauldron = new THREE.Mesh(this.sphereGeo, furnaceMat);
        cauldron.scale.set(8.8, 4.6, 8.8);
        cruciblePivot.add(cauldron);
        crucibleList.push(cruciblePivot);
      } else {
        // Rear dark-armor caged bulging molten amber egg/resin vat (signature rear silhouette!)
        const cradle = new THREE.Mesh(this.cylGeo, armorMat);
        cradle.scale.set(12.2, 10.5, 12.2);
        cradle.position.y = 5.2;
        bg.add(cradle);

        const cruciblePivot = new THREE.Group();
        cruciblePivot.position.y = 15.6;
        bg.add(cruciblePivot);

        const moltenBulb = new THREE.Mesh(this.sphereGeo, furnaceMat);
        moltenBulb.scale.set(9.4, 12.8, 9.4);
        moltenBulb.castShadow = castShadow;
        cruciblePivot.add(moltenBulb);

        for (let ri = 0; ri < 3; ri++) {
          const rib = new THREE.Mesh(this.ringGeo, armorHiMat);
          rib.scale.set(9.6, 12.6, 1.5);
          rib.rotation.y = (ri / 3) * Math.PI;
          cruciblePivot.add(rib);
        }

        const capSp = new THREE.Mesh(this.spikeGeo, armorHiMat);
        capSp.scale.set(1.8, 5.6, 1.8);
        capSp.position.y = 14.5;
        cruciblePivot.add(capSp);
        crucibleList.push(cruciblePivot);
      }
    }
    const cruciblePivots = crucibleList as [THREE.Group, THREE.Group, THREE.Group, THREE.Group];

    // -------------------------------------------------------------------------
    // STAGE 3: CARVED CITADEL DRUM & GLOWING AMBER BARRED "ANGRY EYES" CLERESTORY
    // -------------------------------------------------------------------------
    const drumGroup = new THREE.Group();
    orientGroup.add(drumGroup);

    const drum = new THREE.Mesh(this.cylGeo, clayMat);
    drum.scale.set(29.0, 17.0, 29.0);
    drum.position.y = 19.5;
    drum.castShadow = castShadow;
    drumGroup.add(drum);

    const eyeBand = new THREE.Mesh(this.cylGeo, eyeMat);
    eyeBand.scale.set(29.6, 8.2, 29.6);
    eyeBand.position.y = 29.2;
    drumGroup.add(eyeBand);

    // Dark iron roof deck cap over eyeBand so mid-construction never shows an exposed bright flat disk
    const drumRoofCap = new THREE.Mesh(this.cylGeo, armorMat);
    drumRoofCap.scale.set(30.0, 1.8, 30.0);
    drumRoofCap.position.y = 33.6;
    drumGroup.add(drumRoofCap);

    for (let bi = 0; bi < 24; bi++) {
      const ba = (bi / 24) * Math.PI * 2;
      const bar = new THREE.Mesh(this.boxGeo, armorMat);
      bar.scale.set(1.1, 8.8, 1.9);
      bar.position.set(Math.cos(ba) * 29.8, 29.2, Math.sin(ba) * 29.8);
      bar.rotation.y = -ba;
      drumGroup.add(bar);
    }

    // Angry slanted dark brow ledges above front (+X) golden window eyes
    for (const side of [-1, 1]) {
      const brow = new THREE.Mesh(this.boxGeo, armorHiMat);
      brow.scale.set(4.8, 3.0, 14.5);
      brow.position.set(29.4, 33.0, side * 8.2);
      brow.rotation.x = side * -0.26;
      brow.rotation.y = side * 0.24;
      drumGroup.add(brow);
    }

    // -------------------------------------------------------------------------
    // STAGE 4: COLOSSAL HORNED WAR DOME, JAGGED FURNACE CROWN & BEETLE-BACK CASCADE
    // -------------------------------------------------------------------------
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 32.5;
    orientGroup.add(domeGroup);

    const mainDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
    mainDome.scale.set(31.5, 24.5, 31.5);
    mainDome.castShadow = castShadow;
    domeGroup.add(mainDome);

    const domeCollar = new THREE.Mesh(this.ringGeo, armorHiMat);
    domeCollar.rotation.x = Math.PI * 0.5;
    domeCollar.scale.set(31.4, 31.4, 3.8);
    domeCollar.position.y = 1.6;
    domeGroup.add(domeCollar);

    // 4 huge curved colossal war horns + 4 secondary dorsal spikes
    for (let hi = 0; hi < 8; hi++) {
      const ha = (hi / 8) * Math.PI * 2 + Math.PI / 8;
      const isMajor = hi % 2 === 0;
      const horn = new THREE.Mesh(this.spikeGeo, isMajor ? this.mandibleMat : bronzeMat);
      horn.scale.set(isMajor ? 3.8 : 2.5, isMajor ? 20.0 : 12.0, isMajor ? 3.8 : 2.5);
      horn.position.set(Math.cos(ha) * 24.5, isMajor ? 14.5 : 11.0, Math.sin(ha) * 24.5);
      horn.rotation.z = -Math.cos(ha) * (isMajor ? 0.52 : 0.62);
      horn.rotation.x = Math.sin(ha) * (isMajor ? 0.52 : 0.62);
      horn.castShadow = castShadow;
      domeGroup.add(horn);
    }

    // Towering jagged central crown chimney rising from dome apex!
    const crownShaft = new THREE.Mesh(this.cylGeo, armorHiMat);
    crownShaft.scale.set(9.4, 15.5, 9.4);
    crownShaft.position.y = 27.5;
    crownShaft.castShadow = castShadow;
    domeGroup.add(crownShaft);

    const crownGlowPool = new THREE.Mesh(this.cylGeo, furnaceMat);
    crownGlowPool.scale.set(7.4, 1.8, 7.4);
    crownGlowPool.position.y = 35.0;
    domeGroup.add(crownGlowPool);

    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const spire = new THREE.Mesh(this.spikeGeo, armorHiMat);
      spire.scale.set(2.3, 9.2, 2.3);
      spire.position.set(Math.cos(ca) * 8.4, 36.8, Math.sin(ca) * 8.4);
      spire.rotation.z = -Math.cos(ca) * 0.16;
      spire.rotation.x = Math.sin(ca) * 0.16;
      domeGroup.add(spire);
    }

    // Cascading rear overlapping beetle-back armored spine plates (-X)
    for (let ri = 0; ri < 4; ri++) {
      const plate = new THREE.Mesh(this.domeMoundGeo, ri % 2 === 0 ? armorHiMat : armorMat);
      plate.scale.set(14.5 - ri * 1.4, 14.0 - ri * 2.0, 22.0 - ri * 2.8);
      plate.position.set(-18.0 - ri * 7.2, 4.0 - ri * 4.5, 0);
      plate.rotation.z = 0.28 + ri * 0.12;
      plate.castShadow = castShadow;
      domeGroup.add(plate);
    }

    // 2 animated rising furnace ember/heat plumes
    const makeEmber = (): { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial } => {
      const mat = new THREE.MeshBasicMaterial({
        color: isFire ? 0xfb923c : 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      mesh.scale.set(6.2, 4.8, 6.2);
      mesh.position.y = 37.0;
      domeGroup.add(mesh);
      return { mesh, mat };
    };
    const emberA = makeEmber();
    const emberB = makeEmber();

    // -------------------------------------------------------------------------
    // STAGE 5: FIERCE GIANT FRONT ANT-HEAD WAR GATEWAY (+X) & MANDIBLE BLADES
    // -------------------------------------------------------------------------
    const portalGroup = new THREE.Group();
    portalGroup.position.set(37.5, 0, 0);
    orientGroup.add(portalGroup);

    const gateTunnel = new THREE.Mesh(this.cylGeo, armorMat);
    gateTunnel.scale.set(13.5, 14.0, 13.5);
    gateTunnel.rotation.z = Math.PI * 0.5;
    gateTunnel.position.set(4.0, 10.6, 0);
    gateTunnel.castShadow = castShadow;
    portalGroup.add(gateTunnel);

    const gateCavity = new THREE.Mesh(this.cylGeo, darkMat);
    gateCavity.scale.set(9.8, 2.6, 9.8);
    gateCavity.rotation.z = Math.PI * 0.5;
    gateCavity.position.set(10.8, 9.6, 0);
    portalGroup.add(gateCavity);

    const frontRamp = new THREE.Mesh(this.boxGeo, clayMat);
    frontRamp.scale.set(16.0, 2.2, 14.5);
    frontRamp.position.set(15.5, 1.4, 0);
    frontRamp.rotation.z = -0.18;
    portalGroup.add(frontRamp);

    const browPivot = new THREE.Group();
    browPivot.position.set(6.5, 18.2, 0);
    portalGroup.add(browPivot);

    const snoutShell = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    snoutShell.scale.set(12.2, 9.2, 13.8);
    snoutShell.position.set(2.0, -0.8, 0);
    snoutShell.castShadow = castShadow;
    browPivot.add(snoutShell);

    for (const fz of [-5.2, -2.0, 2.0, 5.2]) {
      const fang = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      fang.scale.set(1.5, Math.abs(fz) > 3 ? 6.2 : 4.4, 1.5);
      fang.position.set(8.6, -3.2, fz);
      fang.rotation.x = Math.PI;
      browPivot.add(fang);
    }

    const buildGateMandible = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(7.5, 14.8, side * 10.6);
      portalGroup.add(pivot);

      const upper = new THREE.Mesh(this.cylGeo, armorHiMat);
      upper.scale.set(3.6, 13.5, 3.6);
      upper.position.set(4.5, -4.0, side * 4.0);
      upper.rotation.x = side * -0.52;
      upper.rotation.z = -0.45;
      upper.castShadow = castShadow;
      pivot.add(upper);

      const blade = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      blade.scale.set(3.0, 15.5, 3.0);
      blade.position.set(12.2, -12.8, side * 7.6);
      blade.rotation.z = Math.PI + 0.55;
      blade.rotation.x = side * -0.22;
      blade.castShadow = castShadow;
      pivot.add(blade);
      return pivot;
    };
    const leftMandiblePivot = buildGateMandible(-1);
    const rightMandiblePivot = buildGateMandible(1);

    // -------------------------------------------------------------------------
    // TITAN INCUBATION CHRYSALIS ORB (GLOWS IN FRONT PLAZA DURING TITAN PRODUCTION!)
    // -------------------------------------------------------------------------
    const incubationGroup = new THREE.Group();
    incubationGroup.position.set(52.0, 0, 18.0);
    incubationGroup.visible = false;
    orientGroup.add(incubationGroup);

    const incCup = new THREE.Mesh(this.ringGeo, armorMat);
    incCup.rotation.x = Math.PI * 0.5;
    incCup.scale.set(9.8, 9.8, 4.4);
    incCup.position.y = 2.0;
    incubationGroup.add(incCup);

    const incubationRing = new THREE.Mesh(this.bldgSelGeo, incubationRingMat);
    incubationRing.scale.set(16.5, 1, 16.5);
    incubationRing.position.y = 1.1;
    incubationGroup.add(incubationRing);

    const incubationOrb = new THREE.Mesh(this.sphereGeo, furnaceMat);
    incubationOrb.scale.set(8.2, 11.4, 8.2);
    incubationOrb.position.y = 9.5;
    incubationOrb.castShadow = castShadow;
    incubationGroup.add(incubationOrb);

    const hatchFlashMesh = new THREE.Mesh(this.sphereGeo, hatchFlashMat);
    hatchFlashMesh.scale.set(0.01, 0.01, 0.01);
    hatchFlashMesh.position.set(52.0, 14.0, 0);
    hatchFlashMesh.visible = false;
    orientGroup.add(hatchFlashMesh);

    // -------------------------------------------------------------------------
    // CRISP XZ UPGRADING & 5-STAGE CONSTRUCTION RINGS (2x2 SCALED)
    // -------------------------------------------------------------------------
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    const upgradeRingA = new THREE.Group();
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(52.0, 1, 52.0);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingB.scale.set(42.0, 1, 42.0);
    upgradeRingB.position.y = 32.0;
    upgradeGroup.add(upgradeRingB);

    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(this.crystalGeo, goldMat);
      gem.scale.set(3.0, 4.8, 3.0);
      gem.position.set(Math.cos(ua) * 52.0, 0, Math.sin(ua) * 52.0);
      upgradeRingA.add(gem);
    }

    const constructRing = new THREE.Mesh(this.bldgSelGeo, constructRingMat);
    constructRing.scale.set(54.0, 1, 54.0);
    constructRing.position.y = 3.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(56.0, 1, 56.0);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      titanChamber: {
        foundationGroup,
        bastionsGroup,
        cruciblePivots,
        drumGroup,
        domeGroup,
        portalGroup,
        browPivot,
        leftMandiblePivot,
        rightMandiblePivot,
        furnaceMat,
        eyeMat,
        emberPuffs: [emberA.mesh, emberB.mesh],
        emberMats: [emberA.mat, emberB.mat],
        incubationGroup,
        incubationOrb,
        incubationRing,
        incubationRingMat,
        hatchFlashMesh,
        hatchFlashMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: domeGroup,
    };
  }

  /**
   * Builds the bespoke 3D Explosive Larva / Chancre ("Larve Explosive", temp_guard) matching 1798628078013_9c156010.jpg:
   *  - Massive swollen translucent golden-amber multi-blister acid sac protruding dramatically on both flanks & rear
   *  - Narrow curved strip of 6 overlapping riveted dark obsidian-slate dorsal armor plates with central & lateral spikes
   *  - Low fierce armored insectoid head with twin glowing golden-orange eyes and curved pincer mandibles
   *  - 6 articulated scuttling brown-chitin legs grounded flush at Y=0 + twin sharp rear tail pincer spikes
   *  - Volatile golden acid-blister strike burst & shockwave ring VFX
   */
  private buildExplosiveLarvaRig(
    root: THREE.Group,
    bodyPivot: THREE.Group,
    leftLegs: THREE.Group,
    rightLegs: THREE.Group,
    mandibles: THREE.Group,
    selectionRing: THREE.Mesh,
    shadow: THREE.Mesh,
    queenType: QueenType,
    team: string,
    isCloaked: boolean,
    castShadow: boolean
  ): AnimatedAntRig {
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const legMat = this.harvesterClayMat;
    const spikeMat = this.mandibleMat;
    const darkMat = this.harvesterDarkCavityMat;

    // Cloned glowing translucent golden-amber volatile acid sac material (disposed in disposeAntRigOverrides)
    const sacMat = this.supportResinBaseMat.clone();
    sacMat.color.setHex(0xfbbf24);
    sacMat.emissive.setHex(0xd97706);
    sacMat.emissiveIntensity = 0.92;
    sacMat.roughness = 0.14;
    sacMat.metalness = 0.04;
    sacMat.clearcoat = 0.96;

    const burstMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Resize ground contact shadow to cradle the wide plump larva belly
    shadow.scale.set(16.5, 16.5, 1);

    const chassisGroup = new THREE.Group();
    bodyPivot.add(chassisGroup);

    // -------------------------------------------------------------------------
    // 1. MASSIVE BULGING TRANSLUCENT GOLDEN-AMBER MULTI-BLISTER ACID SAC ABDOMEN
    // -------------------------------------------------------------------------
    const sacPivot = new THREE.Group();
    sacPivot.position.set(-2.5, 7.6, 0);
    chassisGroup.add(sacPivot);

    // Core plump volatile golden abdomen extending wide to left, right & rear
    const mainSac = new THREE.Mesh(this.sphereGeo, sacMat);
    mainSac.scale.set(10.6, 7.4, 11.4);
    mainSac.castShadow = castShadow;
    sacPivot.add(mainSac);

    // Lower dark-brown fleshy underside cradle anchoring the swollen sac
    const underBelly = new THREE.Mesh(this.sphereGeo, legMat);
    underBelly.scale.set(9.8, 3.0, 9.6);
    underBelly.position.set(-0.4, -4.4, 0);
    sacPivot.add(underBelly);

    // Glossy clustered golden honey-acid blister pustules bulging all over both flanks & rump
    const blisterSpecs: [number, number, number, number][] = [
      // Left & right huge flank blisters (unmistakable dorsal/isometric silhouette!)
      [-1.0, 0.8, 9.6, 4.6],
      [-1.0, 0.8, -9.6, 4.6],
      [3.6, 0.2, 8.2, 3.8],
      [3.6, 0.2, -8.2, 3.8],
      [-6.0, 0.4, 8.0, 4.2],
      [-6.0, 0.4, -8.0, 4.2],
      // Upper flanking blisters peeking right beside the dark armored dorsal spine
      [-2.2, 4.2, 6.2, 3.5],
      [-2.2, 4.2, -6.2, 3.5],
      [2.6, 3.4, 5.4, 3.0],
      [2.6, 3.4, -5.4, 3.0],
      // Rear bulging blisters
      [-9.2, 0.8, 3.8, 3.8],
      [-9.2, 0.8, -3.8, 3.8],
      [-9.8, 2.2, 0, 3.2],
    ];
    for (const [bx, by, bz, br] of blisterSpecs) {
      const blister = new THREE.Mesh(this.sphereGeo, sacMat);
      blister.scale.set(br * 1.05, br * 0.92, br);
      blister.position.set(bx, by, bz);
      sacPivot.add(blister);
    }

    // Twin sharp curved rear tail pincer spikes tucked beneath the bulbous golden rump
    for (const side of [-1, 1]) {
      const tailSpike = new THREE.Mesh(this.spikeGeo, spikeMat);
      tailSpike.scale.set(1.25, 4.8, 1.25);
      tailSpike.position.set(-10.8, -3.2, side * 3.0);
      tailSpike.rotation.z = Math.PI * 0.5 + 0.36;
      tailSpike.rotation.y = side * -0.22;
      sacPivot.add(tailSpike);
    }

    // -------------------------------------------------------------------------
    // 2. CURVED SEGMENTED SPIKED DARK OBSIDIAN-SLATE DORSAL SPINE CARAPACE
    //    (Narrow strip down the spine, exposing the glowing golden sacs on both sides!)
    // -------------------------------------------------------------------------
    const spineSpecs: [number, number, number, number, number, number][] = [
      // [x, y, scaleX, scaleY, scaleZ, pitchZ]
      [6.4, 9.2, 3.6, 2.4, 4.2, -0.34],
      [3.0, 12.6, 4.2, 2.6, 5.2, -0.18],
      [-1.0, 14.8, 4.6, 2.8, 5.6, 0.02],
      [-5.2, 15.0, 4.5, 2.7, 5.4, 0.22],
      [-9.0, 13.4, 4.0, 2.5, 4.8, 0.44],
      [-11.8, 10.6, 3.2, 2.1, 3.8, 0.68],
    ];
    for (let si = 0; si < spineSpecs.length; si++) {
      const [sx, sy, scx, scy, scz, pitch] = spineSpecs[si];
      const pg = new THREE.Group();
      pg.position.set(sx, sy, 0);
      pg.rotation.z = pitch;
      chassisGroup.add(pg);

      const plate = new THREE.Mesh(this.domeMoundGeo, si % 2 === 0 ? armorHiMat : armorMat);
      plate.scale.set(scx, scy, scz);
      plate.castShadow = castShadow;
      pg.add(plate);

      // Sharp central dorsal spine horn
      const cSpike = new THREE.Mesh(this.spikeGeo, spikeMat);
      cSpike.scale.set(0.95, 3.4 + (si === 2 || si === 3 ? 0.8 : 0), 0.95);
      cSpike.position.set(0, scy + 0.9, 0);
      cSpike.rotation.z = 0.22;
      pg.add(cSpike);

      // Paired lateral carapace edge thorns hugging the golden sac seam
      for (const side of [-1, 1]) {
        const lSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
        lSpike.scale.set(0.7, 2.4, 0.7);
        lSpike.position.set(0, scy * 0.45, side * (scz * 0.86));
        lSpike.rotation.x = side * 0.68;
        pg.add(lSpike);
      }
    }

    // -------------------------------------------------------------------------
    // 3. FIERCE LOW INSECTOID HEAD (+X), GLOWING AMBER EYES & MANDIBLE PINCERS
    // -------------------------------------------------------------------------
    const headPivot = new THREE.Group();
    headPivot.position.set(8.8, 5.4, 0);
    chassisGroup.add(headPivot);

    const headSkull = new THREE.Mesh(this.sphereGeo, armorMat);
    headSkull.scale.set(4.2, 3.2, 4.4);
    headSkull.castShadow = castShadow;
    headPivot.add(headSkull);

    const headHelmet = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    headHelmet.scale.set(4.4, 2.8, 4.6);
    headHelmet.position.set(-0.4, 1.2, 0);
    headHelmet.rotation.z = -0.25;
    headPivot.add(headHelmet);

    const browHorn = new THREE.Mesh(this.spikeGeo, spikeMat);
    browHorn.scale.set(0.85, 3.2, 0.85);
    browHorn.position.set(1.4, 3.4, 0);
    browHorn.rotation.z = -0.55;
    headPivot.add(browHorn);

    const mouthDark = new THREE.Mesh(this.sphereGeo, darkMat);
    mouthDark.scale.set(1.8, 1.4, 2.4);
    mouthDark.position.set(2.8, -1.0, 0);
    headPivot.add(mouthDark);

    // Fierce glowing golden-orange insectoid eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.sphereGeo, this.eyeAmberMat);
      eye.scale.set(1.4, 1.15, 1.25);
      eye.position.set(2.4, 0.4, side * 3.1);
      headPivot.add(eye);
    }

    // Articulated curved pincer mandibles
    const buildLarvaMandible = (side: -1 | 1): THREE.Group => {
      const mPivot = new THREE.Group();
      mPivot.position.set(3.2, -1.2, side * 2.1);
      headPivot.add(mPivot);

      const fang = new THREE.Mesh(this.spikeGeo, spikeMat);
      fang.scale.set(0.9, 4.4, 0.9);
      fang.position.set(1.8, -0.4, side * 0.6);
      fang.rotation.z = -Math.PI * 0.5 + 0.18;
      fang.rotation.y = side * 0.34;
      mPivot.add(fang);
      return mPivot;
    };
    const leftMandiblePivot = buildLarvaMandible(-1);
    const rightMandiblePivot = buildLarvaMandible(1);

    // -------------------------------------------------------------------------
    // 4. 6 ARTICULATED SCUTTLING BROWN-CHITIN LEGS GROUNDED FLUSH AT Y = 0
    // -------------------------------------------------------------------------
    const leftLegPivots: THREE.Group[] = [];
    const rightLegPivots: THREE.Group[] = [];
    const legSpecs: [number, number, number][] = [
      // [xOffset, spreadZ, forwardYaw]
      [6.4, 5.0, 0.42],
      [1.8, 7.8, 0.05],
      [-3.4, 8.6, -0.34],
    ];
    for (const [lx, lz, yaw] of legSpecs) {
      for (const side of [-1, 1]) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, 4.4, side * lz);
        legPivot.rotation.y = side * yaw;
        chassisGroup.add(legPivot);

        const femur = new THREE.Mesh(this.cylGeo, legMat);
        femur.scale.set(1.22, 6.2, 1.22);
        femur.position.set(0, 0.5, side * 2.9);
        femur.rotation.x = side * 1.22;
        femur.castShadow = castShadow;
        legPivot.add(femur);

        const tibia = new THREE.Mesh(this.cylGeo, armorMat);
        tibia.scale.set(0.92, 6.6, 0.92);
        tibia.position.set(0, -1.6, side * 6.4);
        tibia.rotation.x = side * 0.34;
        legPivot.add(tibia);

        const claw = new THREE.Mesh(this.spikeGeo, spikeMat);
        claw.scale.set(0.68, 2.0, 0.68);
        claw.position.set(0, -4.1, side * 7.5);
        claw.rotation.x = Math.PI + side * 0.24;
        legPivot.add(claw);

        if (side < 0) leftLegPivots.push(legPivot);
        else rightLegPivots.push(legPivot);
      }
    }

    // -------------------------------------------------------------------------
    // 5. VOLATILE GOLDEN ACID-BLISTER ATTACK BURST VFX (HIDDEN AT IDLE)
    // -------------------------------------------------------------------------
    const burstMesh = new THREE.Mesh(this.sphereGeo, burstMat);
    burstMesh.scale.set(0.01, 0.01, 0.01);
    burstMesh.position.set(6.5, 7.2, 0);
    burstMesh.visible = false;
    root.add(burstMesh);

    const burstRing = new THREE.Mesh(this.bldgSelGeo, burstRingMat);
    burstRing.scale.set(14.0, 1, 14.0);
    burstRing.position.set(4.5, 1.1, 0);
    burstRing.visible = false;
    root.add(burstRing);

    const foodCarryMesh = new THREE.Mesh(this.crystalGeo, this.foodNuggetMat);
    foodCarryMesh.visible = false;
    bodyPivot.add(foodCarryMesh);

    return {
      root,
      bodyPivot,
      leftLegs,
      rightLegs,
      mandibles,
      foodCarryMesh,
      selectionRing,
      explosiveLarvaRig: {
        chassisGroup,
        sacPivot,
        headPivot,
        leftMandiblePivot,
        rightMandiblePivot,
        leftLegPivots,
        rightLegPivots,
        sacMat,
        burstMesh,
        burstMat,
        burstRing,
        burstRingMat,
      },
      caste: 'temp_guard',
      queenType,
      teamColorKey: team,
      isCloaked,
    };
  }

  /**
   * Builds the bespoke 3D Defense Nest ("Nid de Défense", 1x1) matching 1798628080042_b5bdc8fb.jpg:
   *  - Oriented so the fierce front ant-head war gateway & curved mandible legs face +Z (RTS camera)
   *  - Stage 1: Fortified clay plinth + 5 radial spiked dark-armor mucus drainage arches + ribbed side conduits
   *  - Stage 2: Lower bulging glowing golden-amber bio-pustule vats tucked between radial arches
   *  - Stage 3: Carved stone drum + 6 prominent upper arched bays brimming with glowing golden-amber egg bulbs
   *  - Stage 4: Heavy spiked obsidian carapace dome, 6 short angled radial iron mortar tubes, jagged central
   *    crown chimney emitting warm mist, and cascading overlapping rear beetle-back armor plates
   *  - Stage 5: Fierce front ant-head war gateway with snarling brow, fangs, mucus ramp & articulated mandible legs
   */
  private buildDefenseNestHierarchy(
    root: THREE.Group,
    castShadow: boolean
  ): {
    defenseNest: DefenseNestRigParts;
    pulseCore: THREE.Object3D;
  } {
    const amberSacMat = this.supportResinBaseMat.clone();
    amberSacMat.color.setHex(0xfbbf24);
    amberSacMat.emissive.setHex(0xd97706);
    amberSacMat.emissiveIntensity = 0.95;
    amberSacMat.roughness = 0.14;
    amberSacMat.clearcoat = 0.95;

    const chimneySteamMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hatchFlashMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const slowAuraMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const upgradeRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const constructRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const groundRingMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const clayMat = this.harvesterClayMat;
    const armorMat = this.harvesterArmorMat;
    const armorHiMat = this.queenArmorHighlightMat;
    const bronzeMat = this.harvesterBronzeTrimMat;
    const darkMat = this.harvesterDarkCavityMat;

    // Rotate inner architecture -PI/2 so front ant-head gateway (+X local) faces +Z (south, toward RTS camera!)
    const orientGroup = new THREE.Group();
    orientGroup.rotation.y = -Math.PI * 0.5;
    root.add(orientGroup);

    // -------------------------------------------------------------------------
    // STAGE 1: CLAY FORTRESS PLINTH + 5 RADIAL SPIKED MUCUS DRAINAGE ARCHES
    // -------------------------------------------------------------------------
    const foundationGroup = new THREE.Group();
    orientGroup.add(foundationGroup);

    const plinth = new THREE.Mesh(this.cylGeo, clayMat);
    plinth.scale.set(23.2, 9.2, 23.2);
    plinth.position.y = 4.6;
    plinth.castShadow = castShadow;
    plinth.receiveShadow = true;
    foundationGroup.add(plinth);

    const baseRim = new THREE.Mesh(this.ringGeo, armorMat);
    baseRim.rotation.x = Math.PI * 0.5;
    baseRim.scale.set(23.2, 23.2, 2.2);
    baseRim.position.y = 1.6;
    foundationGroup.add(baseRim);

    // 5 radial spiked dark-armor arched mucus tunnels (front 0° reserved for the ant-head war gateway)
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ag = new THREE.Group();
      ag.position.set(Math.cos(a) * 21.4, 0, Math.sin(a) * 21.4);
      ag.rotation.y = -a;
      foundationGroup.add(ag);

      const arch = new THREE.Mesh(this.cylGeo, armorMat);
      arch.scale.set(7.2, 8.6, 7.2);
      arch.rotation.z = Math.PI * 0.5;
      arch.position.set(1.6, 5.4, 0);
      arch.castShadow = castShadow;
      ag.add(arch);

      const archSpike = new THREE.Mesh(this.spikeGeo, armorHiMat);
      archSpike.scale.set(1.3, 4.8, 1.3);
      archSpike.position.set(2.2, 12.6, 0);
      ag.add(archSpike);

      const cav = new THREE.Mesh(this.cylGeo, darkMat);
      cav.scale.set(4.8, 1.4, 4.8);
      cav.rotation.z = Math.PI * 0.5;
      cav.position.set(5.8, 5.0, 0);
      ag.add(cav);

      // Glossy golden mucus oozing out of every side drainage tunnel
      const ooze = new THREE.Mesh(this.domeMoundGeo, amberSacMat);
      ooze.scale.set(6.8, 1.35, 5.5);
      ooze.position.set(7.6, 0.35, 0);
      ag.add(ooze);
    }

    // Ribbed organic side pipes descending down the flanks
    for (const side of [-1, 1]) {
      const pipe = new THREE.Mesh(this.cylGeo, bronzeMat);
      pipe.scale.set(1.7, 12.5, 1.7);
      pipe.position.set(-4.5, 8.2, side * 21.4);
      pipe.rotation.x = side * 0.42;
      foundationGroup.add(pipe);
    }

    // -------------------------------------------------------------------------
    // STAGE 2: LOWER BULGING GOLDEN-AMBER BIO-PUSTULE VATS
    // -------------------------------------------------------------------------
    const vatsGroup = new THREE.Group();
    orientGroup.add(vatsGroup);

    for (let vi = 0; vi < 6; vi++) {
      const a = (vi / 6) * Math.PI * 2 + Math.PI / 6;
      const vat = new THREE.Mesh(this.sphereGeo, amberSacMat);
      vat.scale.set(5.4, 5.8, 5.4);
      vat.position.set(Math.cos(a) * 19.6, 11.4, Math.sin(a) * 19.6);
      vat.castShadow = castShadow;
      vatsGroup.add(vat);
    }

    // -------------------------------------------------------------------------
    // STAGE 3: CARVED STONE DRUM + 6 GLOWING GOLDEN-AMBER ARCHED EGG-BAY BULBS
    // -------------------------------------------------------------------------
    const drumGroup = new THREE.Group();
    orientGroup.add(drumGroup);

    const drum = new THREE.Mesh(this.cylGeo, clayMat);
    drum.scale.set(19.2, 12.5, 19.2);
    drum.position.y = 14.5;
    drum.castShadow = castShadow;
    drumGroup.add(drum);

    // Dark iron deck cap over the drum so mid-construction never shows a hollow flat disk
    const drumCap = new THREE.Mesh(this.cylGeo, armorMat);
    drumCap.scale.set(19.4, 1.6, 19.4);
    drumCap.position.y = 21.0;
    drumGroup.add(drumCap);

    // 6 prominent glowing translucent golden-amber egg-bay dome bulbs ringing the upper waist!
    const sacPivots: THREE.Group[] = [];
    for (let si = 0; si < 6; si++) {
      const a = (si / 6) * Math.PI * 2 + Math.PI / 12;
      const sp = new THREE.Group();
      sp.position.set(Math.cos(a) * 19.6, 18.6, Math.sin(a) * 19.6);
      sp.rotation.y = -a;
      drumGroup.add(sp);

      // Trio cluster of glowing amber egg/larva pods cradled in each arched bay
      const centerPod = new THREE.Mesh(this.sphereGeo, amberSacMat);
      centerPod.scale.set(5.2, 5.4, 5.4);
      centerPod.castShadow = castShadow;
      sp.add(centerPod);

      for (const side of [-1, 1]) {
        const subPod = new THREE.Mesh(this.sphereGeo, amberSacMat);
        subPod.scale.set(3.6, 3.8, 3.8);
        subPod.position.set(-0.6, -0.4, side * 4.6);
        sp.add(subPod);
      }

      // Arched dark-bronze brow frame over each golden egg bay
      const browBar = new THREE.Mesh(this.ringGeo, bronzeMat);
      browBar.rotation.y = Math.PI * 0.5;
      browBar.scale.set(6.2, 6.2, 1.25);
      browBar.position.set(0.8, 0.9, 0);
      sp.add(browBar);

      sacPivots.push(sp);
    }

    // -------------------------------------------------------------------------
    // STAGE 4: SPIKED ARMORED CARAPACE DOME, 6 SHORT MORTAR TUBES, JAGGED CROWN
    //          CHIMNEY & CASCADING REAR BEETLE-BACK ARMOR PLATES
    // -------------------------------------------------------------------------
    const domeGroup = new THREE.Group();
    domeGroup.position.y = 20.6;
    orientGroup.add(domeGroup);

    const carapaceDome = new THREE.Mesh(this.domeMoundGeo, armorMat);
    carapaceDome.scale.set(17.6, 15.6, 17.6);
    carapaceDome.castShadow = castShadow;
    domeGroup.add(carapaceDome);

    const domeCollar = new THREE.Mesh(this.ringGeo, armorHiMat);
    domeCollar.rotation.x = Math.PI * 0.5;
    domeCollar.scale.set(17.8, 17.8, 2.2);
    domeCollar.position.y = 1.1;
    domeGroup.add(domeCollar);

    // 6 short angled dark-iron radial mortar/vent tubes ringing the upper dome crown (matching Top View!)
    for (let mi = 0; mi < 6; mi++) {
      const ma = (mi / 6) * Math.PI * 2 + Math.PI / 6;
      const mg = new THREE.Group();
      mg.rotation.y = -ma;
      domeGroup.add(mg);

      const tube = new THREE.Mesh(this.cylGeo, armorHiMat);
      tube.scale.set(2.35, 9.2, 2.35);
      tube.position.set(11.4, 11.4, 0);
      tube.rotation.z = -0.82;
      tube.castShadow = castShadow;
      mg.add(tube);

      const tubeRim = new THREE.Mesh(this.ringGeo, armorMat);
      tubeRim.rotation.y = Math.PI * 0.5;
      tubeRim.scale.set(2.45, 2.45, 1.35);
      tubeRim.position.set(14.8, 14.4, 0);
      tubeRim.rotation.z = -0.82;
      mg.add(tubeRim);

      const tubeBore = new THREE.Mesh(this.sphereGeo, darkMat);
      tubeBore.scale.set(1.65, 1.65, 1.65);
      tubeBore.position.set(14.6, 14.2, 0);
      mg.add(tubeBore);

      // Curved war horn between mortar tubes
      const ha = ma + Math.PI / 6;
      const horn = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      horn.scale.set(2.2, 11.8, 2.2);
      horn.position.set(Math.cos(ha) * 14.8, 8.8, Math.sin(ha) * 14.8);
      horn.rotation.z = -Math.cos(ha) * 0.58;
      horn.rotation.x = Math.sin(ha) * 0.58;
      horn.castShadow = castShadow;
      domeGroup.add(horn);
    }

    // Jagged spiked central crown chimney rising from dome apex
    const chimney = new THREE.Mesh(this.cylGeo, armorHiMat);
    chimney.scale.set(6.0, 10.2, 6.0);
    chimney.position.y = 18.0;
    chimney.castShadow = castShadow;
    domeGroup.add(chimney);

    const chimneyCore = new THREE.Mesh(this.cylGeo, darkMat);
    chimneyCore.scale.set(4.4, 1.6, 4.4);
    chimneyCore.position.y = 22.8;
    domeGroup.add(chimneyCore);

    for (let ci = 0; ci < 6; ci++) {
      const ca = (ci / 6) * Math.PI * 2;
      const prong = new THREE.Mesh(this.spikeGeo, armorHiMat);
      prong.scale.set(1.5, 6.0, 1.5);
      prong.position.set(Math.cos(ca) * 5.4, 23.8, Math.sin(ca) * 5.4);
      prong.rotation.z = -Math.cos(ca) * 0.16;
      prong.rotation.x = Math.sin(ca) * 0.16;
      domeGroup.add(prong);
    }

    // Cascading overlapping rear beetle-back armor plates (-X)
    for (let ri = 0; ri < 3; ri++) {
      const plate = new THREE.Mesh(this.domeMoundGeo, ri % 2 === 0 ? armorHiMat : armorMat);
      plate.scale.set(10.5 - ri * 1.2, 9.6 - ri * 1.4, 15.5 - ri * 2.0);
      plate.position.set(-12.2 - ri * 5.2, 2.2 - ri * 3.4, 0);
      plate.rotation.z = 0.28 + ri * 0.12;
      plate.castShadow = castShadow;
      domeGroup.add(plate);
    }

    // Subtle rising chimney heat/mucus mist puff
    const chimneySteamMesh = new THREE.Mesh(this.sphereGeo, chimneySteamMat);
    chimneySteamMesh.scale.set(4.2, 3.4, 4.2);
    chimneySteamMesh.position.y = 24.5;
    domeGroup.add(chimneySteamMesh);

    // -------------------------------------------------------------------------
    // STAGE 5: FIERCE FRONT ANT-HEAD WAR GATEWAY (+X) & ARTICULATED MANDIBLE LEGS
    // -------------------------------------------------------------------------
    const portalGroup = new THREE.Group();
    portalGroup.position.set(20.5, 0, 0);
    orientGroup.add(portalGroup);

    const gateArch = new THREE.Mesh(this.cylGeo, armorMat);
    gateArch.scale.set(8.6, 9.6, 8.6);
    gateArch.rotation.z = Math.PI * 0.5;
    gateArch.position.set(2.4, 7.2, 0);
    gateArch.castShadow = castShadow;
    portalGroup.add(gateArch);

    const gateCavity = new THREE.Mesh(this.cylGeo, darkMat);
    gateCavity.scale.set(6.2, 2.0, 6.2);
    gateCavity.rotation.z = Math.PI * 0.5;
    gateCavity.position.set(6.8, 6.4, 0);
    portalGroup.add(gateCavity);

    const mucusRamp = new THREE.Mesh(this.boxGeo, amberSacMat);
    mucusRamp.scale.set(9.8, 1.1, 7.2);
    mucusRamp.position.set(9.2, 0.8, 0);
    mucusRamp.rotation.z = -0.15;
    portalGroup.add(mucusRamp);

    const browPivot = new THREE.Group();
    browPivot.position.set(4.4, 12.2, 0);
    portalGroup.add(browPivot);

    const browShell = new THREE.Mesh(this.domeMoundGeo, armorHiMat);
    browShell.scale.set(8.2, 6.2, 9.2);
    browShell.position.set(1.0, -0.5, 0);
    browShell.castShadow = castShadow;
    browPivot.add(browShell);

    for (const fz of [-3.4, -1.2, 1.2, 3.4]) {
      const fang = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      fang.scale.set(1.05, Math.abs(fz) > 2 ? 4.4 : 3.0, 1.05);
      fang.position.set(5.6, -2.2, fz);
      fang.rotation.x = Math.PI;
      browPivot.add(fang);
    }

    const buildGateMandible = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(4.8, 10.0, side * 7.0);
      portalGroup.add(pivot);

      const upper = new THREE.Mesh(this.cylGeo, armorHiMat);
      upper.scale.set(2.3, 9.2, 2.3);
      upper.position.set(3.0, -2.8, side * 2.6);
      upper.rotation.x = side * -0.5;
      upper.rotation.z = -0.42;
      upper.castShadow = castShadow;
      pivot.add(upper);

      const claw = new THREE.Mesh(this.spikeGeo, this.mandibleMat);
      claw.scale.set(2.0, 10.5, 2.0);
      claw.position.set(8.0, -8.6, side * 5.0);
      claw.rotation.z = Math.PI + 0.52;
      claw.rotation.x = side * -0.22;
      claw.castShadow = castShadow;
      pivot.add(claw);
      return pivot;
    };
    const leftMandiblePivot = buildGateMandible(-1);
    const rightMandiblePivot = buildGateMandible(1);

    // Larva Hatch Burst Flash right at the front gateway mouth
    const hatchFlashMesh = new THREE.Mesh(this.sphereGeo, hatchFlashMat);
    hatchFlashMesh.scale.set(0.01, 0.01, 0.01);
    hatchFlashMesh.position.set(28.0, 8.2, 0);
    hatchFlashMesh.visible = false;
    orientGroup.add(hatchFlashMesh);

    // Crisp XZ Bio-Slow Aura Ring (activated when hasSlowUpgrade is true)
    const slowAuraRing = new THREE.Mesh(this.bldgSelGeo, slowAuraMat);
    slowAuraRing.scale.set(130, 1, 130);
    slowAuraRing.position.y = 0.65;
    slowAuraRing.visible = false;
    root.add(slowAuraRing);

    // Crisp XZ Upgrading & 5-Stage Construction Rings
    const upgradeGroup = new THREE.Group();
    upgradeGroup.visible = false;
    root.add(upgradeGroup);

    const upgradeRingA = new THREE.Group();
    upgradeGroup.add(upgradeRingA);

    const upgradeRingAMesh = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingAMesh.scale.set(29.0, 1, 29.0);
    upgradeRingA.add(upgradeRingAMesh);

    const upgradeRingB = new THREE.Mesh(this.bldgSelGeo, upgradeRingMat);
    upgradeRingB.scale.set(23.0, 1, 23.0);
    upgradeRingB.position.y = 22.0;
    upgradeGroup.add(upgradeRingB);

    const constructRing = new THREE.Mesh(this.bldgSelGeo, constructRingMat);
    constructRing.scale.set(29.5, 1, 29.5);
    constructRing.position.y = 2.0;
    constructRing.visible = false;
    root.add(constructRing);

    const groundRing = new THREE.Mesh(this.bldgSelGeo, groundRingMat);
    groundRing.scale.set(31.0, 1, 31.0);
    groundRing.position.y = 0.85;
    groundRing.visible = false;
    root.add(groundRing);

    return {
      defenseNest: {
        foundationGroup,
        vatsGroup,
        drumGroup,
        domeGroup,
        portalGroup,
        browPivot,
        leftMandiblePivot,
        rightMandiblePivot,
        sacPivots,
        amberSacMat,
        chimneySteamMesh,
        chimneySteamMat,
        hatchFlashMesh,
        hatchFlashMat,
        slowAuraRing,
        slowAuraMat,
        upgradeGroup,
        upgradeRingA,
        upgradeRingB,
        upgradeRingMat,
        constructRing,
        constructRingMat,
        groundRing,
        groundRingMat,
      },
      pulseCore: domeGroup,
    };
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.foodPlants.dispose();
    this.queenTexPack?.dispose();
    this.harvesterTexPack?.dispose();
    this.workerTexPack?.dispose();
    this.geometries.length = 0;
    this.materials.length = 0;
    this.textures.length = 0;
    this.dynamicMatCache.clear();
    this.customGlbTemplates.clear();
  }
}
