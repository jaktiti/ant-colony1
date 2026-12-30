/**
 * Pure, zero-allocation animation evaluators and deterministic asset selectors for:
 *  - Mucus Diffuser ("Bâtiment Diffuseur de Mucus", 1x1)
 *  - Titan Fortress ("Bâtiment des Titans 2x2", 2x2)
 *  - 6 Botanical/Fungal Food Resource Plants
 *  - 3 Sculpted 3D Environment Rock / Boulder Variants
 */

export const MUCUS_DIFFUSER_CONSTRUCTION_DURATION = 5.0;
export const TITAN_CHAMBER_CONSTRUCTION_DURATION = 6.0;

export type FoodResourceVariant =
  | 'amber_mushrooms'
  | 'nectar_flower'
  | 'berry_bush'
  | 'sweet_bulb'
  | 'honeycomb_mound'
  | 'violet_fungus';

export type LegacyFoodResourceStyle = 'sugar' | 'aphid' | 'seed';
export type AnyFoodResourceStyle = FoodResourceVariant | LegacyFoodResourceStyle;

export const FOOD_RESOURCE_VARIANTS: readonly FoodResourceVariant[] = [
  'amber_mushrooms',
  'nectar_flower',
  'berry_bush',
  'sweet_bulb',
  'honeycomb_mound',
  'violet_fungus',
] as const;

export type RockVariantIndex = 0 | 1 | 2; // 0 = Steep Basalt, 1 = Sharp Mineral Schist, 2 = Natural Boulder

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/**
 * Normalizes any resource visual style (new 6 botanical variants or legacy 'sugar' | 'aphid' | 'seed')
 * into one of the 6 sculpted 3D food resource plants.
 */
export function normalizeFoodResourceStyle(
  style: AnyFoodResourceStyle | undefined,
  seedHash = 0
): FoodResourceVariant {
  if (
    style === 'amber_mushrooms' ||
    style === 'nectar_flower' ||
    style === 'berry_bush' ||
    style === 'sweet_bulb' ||
    style === 'honeycomb_mound' ||
    style === 'violet_fungus'
  ) {
    return style;
  }
  const parity = Math.abs(Math.floor(seedHash)) % 2;
  if (style === 'sugar') return parity === 0 ? 'honeycomb_mound' : 'sweet_bulb';
  if (style === 'aphid') return parity === 0 ? 'amber_mushrooms' : 'violet_fungus';
  if (style === 'seed') return parity === 0 ? 'nectar_flower' : 'berry_bush';
  return FOOD_RESOURCE_VARIANTS[Math.abs(Math.floor(seedHash)) % FOOD_RESOURCE_VARIANTS.length];
}

/**
 * Deterministically assigns one of the 3 sculpted rock variants per wall_rock grid tile
 * with balanced visual variety across mountain ridges.
 */
export function selectRockVariant(col: number, row: number): RockVariantIndex {
  const h = Math.abs((col * 73856093) ^ (row * 19349663) ^ ((col + row) * 83492791));
  return (h % 3) as RockVariantIndex;
}

// ============================================================================
// 1. MUCUS DIFFUSER ("BÂTIMENT DIFFUSEUR DE MUCUS") ANIMATION POSE
// ============================================================================

export interface MucusDiffuserAnimInput {
  elapsedTime: number;
  seedOffset: number;
  isActive: boolean;
  isConstructing: boolean;
  constructionProgress: number; // 0..1
}

export interface MucusDiffuserAnimPose {
  // 5-stage progressive build transforms
  foundationScaleXZ: number;
  foundationScaleY: number;
  vatsScale: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  nozzlesScale: number;
  portalScale: number;

  // Living breathing & pressurized mucus diffusion
  domeBreathXZ: number;
  domeBreathY: number;
  domeHeaveY: number;
  vatPulse: [number, number, number, number, number, number];
  mucusGlowIntensity: number;
  droolStretchY: number;

  // 2 staggered vapor puffs jetting out of the 6 radial nozzles + central chimney
  nozzlePuffDist: [number, number];
  nozzlePuffScale: [number, number];
  nozzlePuffOpacity: [number, number];
  crownSteamRiseY: number;
  crownSteamScale: number;
  crownSteamOpacity: number;

  // Ground bio-aura & construction rings
  auraRingScale: number;
  auraRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  constructRingOpacity: number;
  groundRingOpacity: number;
}

export function createMucusDiffuserAnimPose(): MucusDiffuserAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    vatsScale: 1,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    nozzlesScale: 1,
    portalScale: 1,
    domeBreathXZ: 1,
    domeBreathY: 1,
    domeHeaveY: 0,
    vatPulse: [1, 1, 1, 1, 1, 1],
    mucusGlowIntensity: 0.9,
    droolStretchY: 1,
    nozzlePuffDist: [0, 0],
    nozzlePuffScale: [0.5, 0.5],
    nozzlePuffOpacity: [0, 0],
    crownSteamRiseY: 0,
    crownSteamScale: 0.6,
    crownSteamOpacity: 0,
    auraRingScale: 1,
    auraRingOpacity: 0,
    constructRingY: 2,
    constructRingScale: 1,
    constructRingOpacity: 0,
    groundRingOpacity: 0,
  };
}

export function evaluateMucusDiffuserPose(
  input: MucusDiffuserAnimInput,
  out: MucusDiffuserAnimPose
): MucusDiffuserAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;

  if (input.isConstructing) {
    const p = clamp01(input.constructionProgress);
    const s1 = easeOutCubic(p / 0.24);
    const s2 = easeOutBack((p - 0.16) / 0.24);
    const s3 = easeOutCubic((p - 0.36) / 0.28);
    const s4 = easeOutBack((p - 0.60) / 0.22);
    const s5 = easeOutBack((p - 0.78) / 0.22);

    out.foundationScaleXZ = 0.2 + s1 * 0.8;
    out.foundationScaleY = 0.08 + s1 * 0.92;
    out.vatsScale = p > 0.16 ? clamp01(s2) : 0;
    out.domeScaleXZ = p > 0.36 ? 0.3 + s3 * 0.7 : 0;
    out.domeScaleY = p > 0.36 ? 0.12 + s3 * 0.88 : 0;
    out.domeOffsetY = (1 - s3) * -10.0;
    out.nozzlesScale = p > 0.60 ? clamp01(s4) : 0;
    out.portalScale = p > 0.78 ? clamp01(s5) : 0;

    out.domeBreathXZ = 1;
    out.domeBreathY = 1;
    out.domeHeaveY = 0;
    for (let i = 0; i < 6; i++) out.vatPulse[i] = 1;
    out.mucusGlowIntensity = 0.35 + p * 0.55;
    out.droolStretchY = 0.6;
    out.nozzlePuffDist[0] = 0;
    out.nozzlePuffDist[1] = 0;
    out.nozzlePuffScale[0] = 0;
    out.nozzlePuffScale[1] = 0;
    out.nozzlePuffOpacity[0] = 0;
    out.nozzlePuffOpacity[1] = 0;
    out.crownSteamRiseY = 0;
    out.crownSteamScale = 0;
    out.crownSteamOpacity = 0;
    out.auraRingScale = 1;
    out.auraRingOpacity = 0;

    out.constructRingY = 2.0 + p * 32.0;
    out.constructRingScale = 1.05 - p * 0.22;
    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.65;
    out.groundRingOpacity = 0.45 * (1 - p * 0.5);
    return out;
  }

  out.foundationScaleXZ = 1;
  out.foundationScaleY = 1;
  out.vatsScale = 1;
  out.domeScaleXZ = 1;
  out.domeScaleY = 1;
  out.domeOffsetY = 0;
  out.nozzlesScale = 1;
  out.portalScale = 1;
  out.constructRingOpacity = 0;
  out.groundRingOpacity = 0;

  const activeMul = input.isActive ? 1.0 : 0.25;
  const breath = Math.sin(t * 2.1 + seed);
  out.domeBreathXZ = 1 + breath * 0.032 * activeMul;
  out.domeBreathY = 1 - breath * 0.025 * activeMul;
  out.domeHeaveY = Math.max(0, breath) * 0.9 * activeMul;

  for (let i = 0; i < 6; i++) {
    const wave = Math.sin(t * 2.7 + seed + i * 1.05);
    out.vatPulse[i] = 1 + wave * 0.095 * activeMul;
  }

  out.mucusGlowIntensity = input.isActive
    ? 0.92 + Math.sin(t * 2.8 + seed) * 0.24
    : 0.24 + Math.sin(t * 1.1 + seed) * 0.05;
  out.droolStretchY = 0.92 + (0.5 + 0.5 * Math.sin(t * 2.4 + seed)) * 0.34 * activeMul;

  if (input.isActive) {
    for (let pi = 0; pi < 2; pi++) {
      const cycle = ((t * 0.58 + seed * 0.31 + pi * 0.5) % 1 + 1) % 1;
      out.nozzlePuffDist[pi] = 2.0 + cycle * 12.5;
      out.nozzlePuffScale[pi] = 0.45 + cycle * 1.15;
      out.nozzlePuffOpacity[pi] = Math.sin(cycle * Math.PI) * 0.44;
    }
    const crownCycle = ((t * 0.42 + seed * 0.23) % 1 + 1) % 1;
    out.crownSteamRiseY = crownCycle * 15.0;
    out.crownSteamScale = 0.55 + crownCycle * 1.15;
    out.crownSteamOpacity = Math.sin(crownCycle * Math.PI) * 0.42;

    const auraCycle = ((t * 0.34 + seed * 0.17) % 1 + 1) % 1;
    out.auraRingScale = 0.85 + auraCycle * 0.55;
    out.auraRingOpacity = Math.sin(auraCycle * Math.PI) * 0.28;
  } else {
    out.nozzlePuffDist[0] = 0;
    out.nozzlePuffDist[1] = 0;
    out.nozzlePuffScale[0] = 0;
    out.nozzlePuffScale[1] = 0;
    out.nozzlePuffOpacity[0] = 0;
    out.nozzlePuffOpacity[1] = 0;
    out.crownSteamRiseY = 0;
    out.crownSteamScale = 0;
    out.crownSteamOpacity = 0;
    out.auraRingScale = 1;
    out.auraRingOpacity = 0;
  }

  return out;
}

// ============================================================================
// 2. TITAN FORTRESS 2x2 ("BÂTIMENT DES TITANS 2x2") ANIMATION POSE
// ============================================================================

export interface TitanChamberAnimInput {
  elapsedTime: number;
  seedOffset: number;
  isProducingTitan: boolean;
  productionProgress: number; // 0..1 while Titan incubates
  hatchElapsed: number;       // seconds since Titan hatched, or < 0
  isUpgrading: boolean;
  isConstructing: boolean;
  constructionProgress: number; // 0..1
}

export interface TitanChamberAnimPose {
  // 5-stage monumental construction
  foundationScaleXZ: number;
  foundationScaleY: number;
  bastionsScale: number;
  drumScaleXZ: number;
  drumScaleY: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  portalScale: number;

  // Heavy citadel breathing & furnace pulse
  domeBreathXZ: number;
  domeBreathY: number;
  domeHeaveY: number;
  furnaceGlowIntensity: number;
  cruciblePulse: [number, number, number, number];
  browPitchZ: number;
  mandibleSpread: number;

  // Rising crown furnace steam / ember plumes
  emberRiseY: [number, number];
  emberScale: [number, number];
  emberOpacity: [number, number];

  // Titan Incubation Chrysalis & Hatch Burst
  incubationOrbScale: number;
  incubationOrbVisible: boolean;
  incubationRingScale: number;
  incubationRingOpacity: number;
  hatchFlashScale: number;
  hatchFlashOpacity: number;

  // Upgrading & Construction rings
  upgradeRingY: number;
  upgradeRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  constructRingOpacity: number;
  groundRingOpacity: number;
}

export function createTitanChamberAnimPose(): TitanChamberAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    bastionsScale: 1,
    drumScaleXZ: 1,
    drumScaleY: 1,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    portalScale: 1,
    domeBreathXZ: 1,
    domeBreathY: 1,
    domeHeaveY: 0,
    furnaceGlowIntensity: 1.0,
    cruciblePulse: [1, 1, 1, 1],
    browPitchZ: 0,
    mandibleSpread: 0,
    emberRiseY: [0, 0],
    emberScale: [0.5, 0.5],
    emberOpacity: [0, 0],
    incubationOrbScale: 0,
    incubationOrbVisible: false,
    incubationRingScale: 1,
    incubationRingOpacity: 0,
    hatchFlashScale: 1,
    hatchFlashOpacity: 0,
    upgradeRingY: 6,
    upgradeRingOpacity: 0,
    constructRingY: 2,
    constructRingScale: 1,
    constructRingOpacity: 0,
    groundRingOpacity: 0,
  };
}

export function evaluateTitanChamberPose(
  input: TitanChamberAnimInput,
  out: TitanChamberAnimPose
): TitanChamberAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;

  if (input.isConstructing) {
    const p = clamp01(input.constructionProgress);
    const s1 = easeOutCubic(p / 0.22);
    const s2 = easeOutBack((p - 0.16) / 0.24);
    const s3 = easeOutCubic((p - 0.34) / 0.24);
    const s4 = easeOutCubic((p - 0.54) / 0.26);
    const s5 = easeOutBack((p - 0.76) / 0.24);

    out.foundationScaleXZ = 0.2 + s1 * 0.8;
    out.foundationScaleY = 0.08 + s1 * 0.92;
    out.bastionsScale = p > 0.16 ? clamp01(s2) : 0;
    out.drumScaleXZ = p > 0.34 ? 0.35 + s3 * 0.65 : 0;
    out.drumScaleY = p > 0.34 ? 0.12 + s3 * 0.88 : 0;
    out.domeScaleXZ = p > 0.54 ? 0.3 + s4 * 0.7 : 0;
    out.domeScaleY = p > 0.54 ? 0.12 + s4 * 0.88 : 0;
    out.domeOffsetY = (1 - s4) * -14.0;
    out.portalScale = p > 0.76 ? clamp01(s5) : 0;

    out.domeBreathXZ = 1;
    out.domeBreathY = 1;
    out.domeHeaveY = 0;
    out.furnaceGlowIntensity = 0.4 + p * 0.6;
    for (let i = 0; i < 4; i++) out.cruciblePulse[i] = 1;
    out.browPitchZ = 0;
    out.mandibleSpread = 0;
    out.emberRiseY[0] = 0;
    out.emberRiseY[1] = 0;
    out.emberScale[0] = 0;
    out.emberScale[1] = 0;
    out.emberOpacity[0] = 0;
    out.emberOpacity[1] = 0;
    out.incubationOrbVisible = false;
    out.incubationOrbScale = 0;
    out.incubationRingScale = 1;
    out.incubationRingOpacity = 0;
    out.hatchFlashScale = 1;
    out.hatchFlashOpacity = 0;
    out.upgradeRingY = 8;
    out.upgradeRingOpacity = 0;

    out.constructRingY = 3.0 + p * 44.0;
    out.constructRingScale = 1.04 - p * 0.2;
    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.62;
    out.groundRingOpacity = 0.48 * (1 - p * 0.45);
    return out;
  }

  out.foundationScaleXZ = 1;
  out.foundationScaleY = 1;
  out.bastionsScale = 1;
  out.drumScaleXZ = 1;
  out.drumScaleY = 1;
  out.domeScaleXZ = 1;
  out.domeScaleY = 1;
  out.domeOffsetY = 0;
  out.portalScale = 1;
  out.constructRingOpacity = 0;
  out.groundRingOpacity = 0;

  const prodBoost = input.isProducingTitan ? 1.0 : 0.0;
  const prodProg = clamp01(input.productionProgress);

  const breathRate = input.isProducingTitan ? 3.2 : 1.55;
  const breath = Math.sin(t * breathRate + seed);
  out.domeBreathXZ = 1 + breath * (0.022 + prodBoost * 0.022);
  out.domeBreathY = 1 - breath * (0.018 + prodBoost * 0.018);
  out.domeHeaveY = Math.max(0, breath) * (0.9 + prodBoost * 1.1);

  out.furnaceGlowIntensity =
    0.95 +
    Math.sin(t * (2.2 + prodBoost * 3.0) + seed) * (0.22 + prodBoost * 0.28) +
    prodBoost * (0.45 + prodProg * 0.55);

  for (let i = 0; i < 4; i++) {
    const wave = Math.sin(t * (2.5 + prodBoost * 2.4) + seed + i * 1.57);
    out.cruciblePulse[i] = 1 + wave * (0.07 + prodBoost * 0.08);
  }

  out.browPitchZ = Math.sin(t * (1.8 + prodBoost * 2.2) + seed) * (0.05 + prodBoost * 0.07);
  out.mandibleSpread =
    0.04 + (0.5 + 0.5 * Math.sin(t * (1.6 + prodBoost * 2.8) + seed)) * (0.09 + prodBoost * 0.16);

  // 2 rising furnace steam/ember plumes from the jagged central crown chimney
  for (let ei = 0; ei < 2; ei++) {
    const cycle = ((t * (0.38 + prodBoost * 0.28) + seed * 0.19 + ei * 0.5) % 1 + 1) % 1;
    out.emberRiseY[ei] = cycle * (16.0 + prodBoost * 8.0);
    out.emberScale[ei] = 0.55 + cycle * (1.05 + prodBoost * 0.45);
    out.emberOpacity[ei] = Math.sin(cycle * Math.PI) * (0.32 + prodBoost * 0.28);
  }

  // Incubating Titan Molten Egg / Crucible Surge in front gateway plaza during Titan production
  out.incubationOrbVisible = input.isProducingTitan;
  if (input.isProducingTitan) {
    const heartbeat = 1 + Math.sin(t * (4.5 + prodProg * 4.5)) * 0.08;
    out.incubationOrbScale = (0.42 + prodProg * 0.65) * heartbeat;
    out.incubationRingScale = 0.92 + Math.sin(t * 3.8) * 0.14;
    out.incubationRingOpacity = 0.42 + prodProg * 0.45;
  } else {
    out.incubationOrbScale = 0;
    out.incubationRingScale = 1;
    out.incubationRingOpacity = 0;
  }

  // Molten hatch burst flash right as a Titan emerges
  if (input.hatchElapsed >= 0 && input.hatchElapsed < 0.85) {
    const hp = input.hatchElapsed / 0.85;
    out.hatchFlashScale = 0.7 + easeOutCubic(hp) * 2.1;
    out.hatchFlashOpacity = (1 - hp) * (1 - hp) * 0.9;
  } else {
    out.hatchFlashScale = 1;
    out.hatchFlashOpacity = 0;
  }

  if (input.isUpgrading) {
    out.upgradeRingY = 8.0 + (0.5 + 0.5 * Math.sin(t * 2.4)) * 28.0;
    out.upgradeRingOpacity = 0.55 + Math.sin(t * 4.5) * 0.2;
  } else {
    out.upgradeRingY = 8.0;
    out.upgradeRingOpacity = 0;
  }

  return out;
}
