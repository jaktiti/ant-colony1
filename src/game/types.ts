/**
 * Ant Colony - StarCraft II Arcade Sim
 * Core Types & Data Definitions
 */

import { FogTarget } from './fogOfWar';

export type AntCaste = 'worker' | 'soldier' | 'spitter' | 'titan' | 'queen' | 'temp_guard';

export type ResourceType = 'food';

export type AntState = 'idle' | 'moving' | 'gathering' | 'returning' | 'digging' | 'attacking' | 'fleeing';

export interface Vector2D {
  x: number;
  y: number;
}

export type AntOrderType = 'move' | 'attack' | 'attack_move' | 'gather' | 'dig' | 'patrol' | 'build';

export type AntCommandMode = 'auto' | 'move' | 'attack_move' | 'attack_target' | 'hold' | 'patrol' | 'build';

export interface PendingBuildOrder {
  id: string;
  type: BuildingType;
  col: number;
  row: number;
  tileWidth: number;
  tileHeight: number;
  worldX: number;
  worldY: number;
  costFood: number;
}

export interface AntOrder {
  type: AntOrderType;
  targetPos?: Vector2D | null;
  targetEntityId?: string | null;
  targetTileKey?: string | null;
  pendingBuildId?: string | null;
  patrolOrigin?: Vector2D | null;
  patrolWaypoints?: Vector2D[];
  description?: string;
}

export interface AntEntity {
  id: string;
  caste: AntCaste;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  speed: number;
  maxHp: number;
  hp: number;
  damage: number;
  range: number;
  attackCooldown: number;
  lastAttackTime: number;
  state: AntState;
  targetPos: Vector2D | null;
  targetEntityId: string | null;
  targetTileKey: string | null;
  carryingType: 'food' | null;
  carryingAmount: number;
  selected: boolean;
  legPhase: number;
  hitFlashTimer: number;
  assignedBuildingId?: string; // for dedicated harvester, storage carrier, or support supplier workers
  workerRole?: 'forager' | 'storage_carrier' | 'support_supplier'; // Logistic role for workers
  isTemporary?: boolean;       // for defense building spawned units
  tempLifetime?: number;
  isCloaked?: boolean;         // stealth camouflage mode
  energy?: number;             // Queen energy
  maxEnergy?: number;          // Queen max energy (150)
  pathWaypoints?: Vector2D[];  // Real-time A* waypoints
  pathIndex?: number;          // Current waypoint index
  pathTimer?: number;          // Real-time path recalculation timer
  team?: 'red' | 'blue' | 'green' | 'purple'; // Colony team for PvP & CTF
  hasFlag?: boolean;           // Carrying sacred Nectar Flag in CTF mode
  orderQueue?: AntOrder[];     // Shift-queued orders chain (Waypoints)
  queenType?: QueenType;       // Queen personality & army specialization ('standard' | 'fire')
  hasManualOrder?: boolean;    // Explicit player command (prevents autonomous patrol overriding player orders)
  patrolTimer?: number;        // Timer between autonomous patrol waypoint updates
  commandMode?: AntCommandMode; // SC2 command stance ('move' = strict disengage, 'attack_move', 'hold', 'patrol', 'build', 'auto')
  patrolOrigin?: Vector2D | null; // Origin point for SC2 Patrol loop
  patrolTarget?: Vector2D | null; // Destination point for SC2 Patrol loop
  patrolWaypoints?: Vector2D[] | null; // Multi-point patrol route [A, B, C, D...] (loops A -> B -> C -> D -> A)
  patrolWaypointIndex?: number;   // Active waypoint index inside patrolWaypoints
  activeBuildId?: string | null;  // Pending building construction assigned to the Queen
  lastBuildTime?: number;         // Timestamp (sec) when the Queen constructed a building (triggers 3D build animation)
  lastBuildDuration?: number;     // Duration (sec) of the Queen's active construction bio-weaving animation (e.g. 5.0s)
  lastHarvestTime?: number;       // Timestamp (sec) when a Resource Worker harvested/picked up food (triggers 3D harvest animation)
  lastDepositTime?: number;       // Timestamp (sec) when a Resource Worker deposited food (triggers 3D deposit animation)
  workerActionTimer?: number;     // Brief visual pause (sec) facing target while completing harvest or deposit animation
  workerActionStartX?: number;    // Worker X when action pause started (auto-cancels if repositioned or manually ordered)
  workerActionStartY?: number;    // Worker Y when action pause started
  workerActionFaceX?: number;     // Target X to face during active harvest or deposit animation
  workerActionFaceY?: number;     // Target Y to face during active harvest or deposit animation
  depositTargetBuildingId?: string; // Currently reserved Forager Nest target for smart anti-overflow deposit routing
  spitterForm?: 'base' | 'heavy';   // Spitter evolution form: base ('Cracheur') or mutated ('Cracheur Lourd / Artilleur Lourd')
  isMorphing?: boolean;             // True while encased in mutation egg cocoon evolving into Heavy Artillery Spitter
  morphTimer?: number;              // Remaining morph seconds
  morphDuration?: number;           // Total morph duration in seconds
  lastMorphCompleteTime?: number;   // Timestamp (sec) when Heavy Spitter broke out of its mutation egg cocoon
}

export type QueenType = 'standard' | 'fire';

export type GameMode = 'waves' | 'pvp' | 'ctf';

export type MapSizeId = 'small' | 'medium' | 'large' | 'colossal';

export interface MapSizeConfig {
  id: MapSizeId;
  name: string;
  gridSize: number; // 28, 36, 44, 65 (square)
  worldSize: number; // gridSize * 60
  description: string;
  badge: string;
}

export type MapLayoutId = 'random' | 'fixed_radial' | 'fixed_bastions';

export interface MapLayoutConfig {
  id: MapLayoutId;
  name: string;
  category: 'random' | 'fixed';
  description: string;
  icon: string;
}

export const MAP_SIZES: Record<MapSizeId, MapSizeConfig> = {
  small: {
    id: 'small',
    name: 'Petite',
    gridSize: 28,
    worldSize: 28 * 60, // 1680px
    description: '28x28 cases · Escarmouches rapides et affrontements rapprochés',
    badge: '28x28 (Rapide)',
  },
  medium: {
    id: 'medium',
    name: 'Moyenne',
    gridSize: 36,
    worldSize: 36 * 60, // 2160px
    description: '36x36 cases · Format standard équilibré et tactique',
    badge: '36x36 (Standard)',
  },
  large: {
    id: 'large',
    name: 'Grande',
    gridSize: 44,
    worldSize: 44 * 60, // 2640px
    description: '44x44 cases · Vastes cavernes et développement étendu',
    badge: '44x44 (Vaste)',
  },
  colossal: {
    id: 'colossal',
    name: 'Colossale',
    gridSize: 65,
    worldSize: 65 * 60, // 3900px
    description: '65x65 cases · Arène colossale géante pour guerres totales et armées massives',
    badge: '65x65 (Colossale)',
  },
};

export const MAP_LAYOUTS: Record<MapLayoutId, MapLayoutConfig> = {
  random: {
    id: 'random',
    name: 'Cavernes Sauvages (Aléatoire)',
    category: 'random',
    description: 'Génération procédurale avec bordures rocheuses asymétriques et clairière centrale',
    icon: '🎲',
  },
  fixed_radial: {
    id: 'fixed_radial',
    name: 'Terrier Radial (Fixe 1)',
    category: 'fixed',
    description: 'Grande clairière centrale circulaire avec allées d’accès en étoile vers les 4 terriers',
    icon: '⭐',
  },
  fixed_bastions: {
    id: 'fixed_bastions',
    name: 'Quatre Bastions (Fixe 2)',
    category: 'fixed',
    description: 'Arène centrale entourée de 4 chambres fortifiées dans les quadrants et bordures rocheuses',
    icon: '🏰',
  },
};

export interface CTFState {
  flagPos: Vector2D;
  flagCarrierId: string | null;
  flagCarrierTeam: 'red' | 'blue' | 'green' | 'purple' | null;
  scores: Record<'red' | 'blue' | 'green' | 'purple', number>;
  scoreLimit: number;
}

export type BuildingType =
  | 'harvester'
  | 'defense_nest'
  | 'soldier_chamber'
  | 'spitter_den'
  | 'titan_chamber'
  | 'turret'
  | 'mucus_spreader'
  | 'storage_depot'
  | 'support_bastion';

export interface BuildingEntity {
  id: string;
  type: BuildingType;
  name: string;
  gridX: number;
  gridY: number;
  tileWidth: number; // 1 or 2
  tileHeight: number; // 1 or 2
  worldX: number;
  worldY: number;
  radius: number;
  hp: number;
  maxHp: number;
  costFood: number;
  spawnTimer: number;
  spawnInterval: number;
  spawnedUnitIds: string[];
  unitRespawnTimer?: number;                   // Countdown to auto-replenish lost unit
  lastUnitHatchTime?: number;                  // Timestamp (sec) when this building most recently hatched a soldier/unit
  hasSlowUpgrade: boolean;
  slowRadius: number;
  mode?: 'standard' | 'stealth_worker' | 'passive_siphon'; // For Harvester buildings
  specialization?: 'none' | 'stealth_worker' | 'passive_siphon'; // Permanent specialization
  passiveTimer?: number;                       // For passive siphon (+2 every 4s)
  localFood?: number;                          // Local food buffer on Forager Nest awaiting Storage carrier pickup
  localFoodCapacity?: number;                  // Max local buffer on Forager Nest (120 / 240 / 480)
  harvesterProductionLevel?: number;           // Personal Forager Nest production multiplier tier (0=x1, 1=x2, 2=x4; requires 20/20 nests to queue)
  storageWorkerLevel?: number;                 // Personal Storage Depot extra carrier workers (0..2 -> 2..4 workers)
  storageTierLevel?: number;                   // Personal Storage Depot capacity tier (0..7 -> 2000..16000)
  storageUpkeepPaused?: boolean;               // True when tier 5-7 wave upkeep wasn't met (temporarily drops to tier 4)
  supportMitigationLevel?: number;             // Personal Support Bastion damage reduction tier (0..6 -> 10%..70%)
  supportLinkLevel?: number;                   // Personal Support Bastion linked targets tier (0..2 -> 2..4 buildings)
  linkedBuildingIds?: string[];                // Friendly adjacent (<=1 tile) buildings protected by this Support Bastion
  internalFood?: number;                       // Internal fuel food reserve on Support Bastion (required for mitigation)
  internalFoodCapacity?: number;               // Max internal food reserve on Support Bastion
  lastSupportAbsorbTime?: number;              // Timestamp (sec) when this Support Bastion absorbed damage for a linked building
  lastSupportAbsorbTargetId?: string;          // ID of the linked building most recently shielded by this Support Bastion
  lastSupportProtectedTime?: number;           // Timestamp (sec) when this building had incoming damage absorbed by a Support Bastion
  turretAttackTimer?: number;                  // For turret shooting
  lastTurretAttackTime?: number;               // Timestamp (sec) of most recent turret shot for 3D recoil/muzzle VFX
  turretAimAngle?: number;                     // Last 2D sim aim angle (rad) when turret fired
  turretRange?: number;
  turretDamage?: number;
  turretDamageLevel?: number;                  // Local turret damage upgrade level (0..4)
  turretRangeLevel?: number;                   // Local turret range upgrade level (0..3)
  turretRegenLevel?: number;                   // Local turret regen upgrade level (0..2)
  turretHpLevel?: number;                      // Local turret HP upgrade level (0..4)
  buildingRegenLevel?: number;                 // Personal building regen upgrade level (0..2, all buildings)
  defenseGuardLevel?: number;                  // Personal defense nest guard capacity level (0..3 -> 2..5 guards)
  researchQueue?: ResearchQueueItem[];         // Local building research queue (max 3)
  regenTimer?: number;                         // For personal building HP regeneration
  upkeepTimer?: number;                        // For mucus spreader upkeep (consumes 2 every 4s)
  isActive?: boolean;                          // If mucus spreader has food
  team?: 'red' | 'blue' | 'green' | 'purple';  // Colony team
  purchasedUnitCount?: number;                 // Extra units bought on this building (0 to 10 max)
  targetUnitCapacity?: number;                 // Total units maintained (base 1 + purchasedUnitCount)
  isProducingTitan?: boolean;                  // True while Titan is being constructed
  titanProductionTimer?: number;               // Remaining seconds for Titan production
  titanProductionDuration?: number;            // Total seconds for Titan production (e.g. 15s)
  isConstructing?: boolean;                    // True while building is undergoing progressive construction (e.g. 5s)
  constructionProgress?: number;               // Normalized construction progress in [0..1]
  constructionDuration?: number;               // Total construction duration in seconds (5.0s for Harvest Nest)
  rallyPoint?: { x: number; y: number } | null; // Classic single rally point (new units march & guard here)
  patrolRallyPoints?: Vector2D[];               // Multi-point patrol route (min 2 pts: A -> B -> C -> D -> A)
}

export interface MapTile {
  col: number;
  row: number;
  x: number;
  y: number;
  blocked: boolean;      // true = wall block, false = cleared corridor
  hasMucus: boolean;     // true once cleared in burrow; buildings can only be placed on mucus (except mucus spreader)
  hp: number;
  maxHp: number;
  type: 'wall_dirt' | 'wall_rock' | 'cleared';
}

export type EnemyType =
  | 'termite'
  | 'spider'
  | 'centipede'
  | 'spitter_bug'
  | 'beetle_boss'
  | 'mantis_boss'
  | 'termite_queen';

export interface EnemyEntity {
  id: string;
  type: EnemyType;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  speed: number;
  maxHp: number;
  hp: number;
  damage: number;
  range: number;
  attackCooldown: number;
  lastAttackTime: number;
  targetPos: Vector2D | null;
  targetAntId: string | null;
  telegraphTimer: number; // visual windup telegraph before attack
  isTelegraphing: boolean;
  hitFlashTimer: number;
  bountyFood: number;
  armor: number;
  pathWaypoints?: Vector2D[];
  pathTimer?: number;
  shootCooldownTimer?: number; // for ranged enemy
  visionRange?: number;        // Field of vision (champ de vision)
  targetBuildingId?: string | null; // Targeted building in field of vision
  spottedTargetType?: 'ant' | 'building' | null;
  fogTarget?: FogTarget; // Fog of War visibility and culling component
}

export interface ResourceNode {
  id: string;
  type: ResourceType;
  visualStyle?:
    | 'sugar'
    | 'aphid'
    | 'seed'
    | 'amber_mushrooms'
    | 'nectar_flower'
    | 'berry_bush'
    | 'sweet_bulb'
    | 'honeycomb_mound'
    | 'violet_fungus';
  x: number;
  y: number;
  amount: number;
  maxAmount: number;
  radius: number;
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  damage: number;
  isFriendly: boolean;
  type: 'acid' | 'acid_heavy' | 'web' | 'spine' | 'fire' | 'fire_meteor';
  life: number;
  maxLife: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface PheromoneBeacon {
  x: number;
  y: number;
  type: 'gather' | 'attack' | 'rally';
  life: number;
}

export type QueenUpgradeId =
  | 'meleeDamageLevel'
  | 'globalArmorLevel'
  | 'unitRegenLevel'
  | 'queenEnergyRegenLevel'
  | 'soldierSpeedLevel'
  | 'spitterDamageLevel'
  | 'titanHpLevel';

export type TurretUpgradeId =
  | 'turretDamageLevel'
  | 'turretRangeLevel'
  | 'turretRegenLevel'
  | 'turretHpLevel';

export type BuildingUpgradeId =
  | TurretUpgradeId
  | 'buildingRegenLevel'
  | 'defenseGuardLevel'
  | 'harvesterProductionLevel'
  | 'storageWorkerLevel'
  | 'storageTierLevel'
  | 'supportMitigationLevel'
  | 'supportLinkLevel';

export interface ResearchQueueItem {
  id: string;
  upgradeId: QueenUpgradeId | BuildingUpgradeId;
  name: string;
  targetLevel: number;
  costFood: number;
  duration: number;
  remaining: number;
}

export interface UpgradesState {
  // Générales (Colonie via Reine)
  meleeDamageLevel: number;       // 0..4 (Reine + murs/rochers, Ouvrières, Soldats, Titans, Gardes)
  globalArmorLevel: number;       // 0..4 (Réduction de dégâts sur TOUTES les unités)
  unitRegenLevel: number;         // 0..3 (Régénération PV passive sur TOUTES les unités)
  queenEnergyRegenLevel: number;  // 0..4 (Régénération d'énergie de la Reine)

  // Spécialisées (via Reine)
  soldierSpeedLevel: number;      // 0..1 (Vitesse de déplacement des Soldats uniquement)
  spitterDamageLevel: number;     // 0..4 (Dégâts d'acide personnels des Cracheurs)
  titanHpLevel: number;           // 0..2 (+150 PV max par niveau pour les Titans)
}

export interface WaveInfo {
  waveNumber: number;
  totalWaves: number;
  timeRemaining: number;
  waveDuration: number;
  incomingWarning: boolean;
  isWaveActive: boolean;
  enemyCount: number;
  isEndlessMode?: boolean;
}

export interface ColonyResources {
  food: number;
  maxFood?: number;
  larvae: number;
  maxLarvae: number;
  population: number;
  maxPopulation: number;
}

export interface PlayerLeaderboardEntry {
  rank: number;
  pseudo: string;
  team: 'red' | 'blue' | 'green' | 'purple';
  isPlayer: boolean;
  isWinner: boolean;
  buildingsConstructed: number;
  economyGathered: number;
  unitsProduced: number;
  enemiesDefeated: number;
  score: number;
}

export interface RunStats {
  score: number;
  enemiesDefeated: number;
  antsHatched: number;
  foodGathered: number;
  dirtExcavated: number;
  wavesCleared: number;
  elapsedTime: number;
  buildingsConstructed: number;
  leaderboard?: PlayerLeaderboardEntry[];
}
