/**
 * Pure zero-allocation kinematics & living animation evaluator for the 3D Spitter Hatchery 2x1
 * ("Bâtiment des Cracheurs 2x1").
 *
 * Covers:
 *  - 5-stage progressive bio-weaving construction (5.0s)
 *  - Living toxic breathing across the 2x1 elongated beetle-carapace body:
 *      * Front horned dome & elongated rear segmented dorsal armor heave rhythmically
 *      * 4 flanking glowing toxic lime-green acid vat bladders throb with phase stagger
 *      * Apex jagged toxic chimney vents rising acid steam puffs
 *      * Glowing acid-green barred clerestory eyes flicker hotter during incubation
 *      * Fierce front ant-head gateway brow & twin curved mandibles flex menacingly
 *  - Incubating Acid Spitter Egg beside the entrance whenever a Spitter is in production + hatch flash
 *  - Upgrading calibration forge rings when researching personal building upgrades
 */

export const SPITTER_DEN_CONSTRUCTION_DURATION = 5.0;
export const SPITTER_RESPAWN_DURATION = 10.0;
export const SPITTER_HATCH_FLASH_DURATION = 0.95;

export interface SpitterDenAnimInput {
  elapsedTime: number;
  seedOffset: number;
  isProducing: boolean;
  productionProgress: number;
  hatchElapsed: number;
  isUpgrading: boolean;
  isConstructing: boolean;
  constructionProgress: number;
}

export interface SpitterDenAnimPose {
  // 5-stage progressive construction
  foundationScaleXZ: number;
  foundationScaleY: number;
  bodyScaleXZ: number;
  bodyScaleY: number;
  vatsScale: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  portalAndHornsScale: number;

  // Living toxic breathing & bubbling
  domeBreathXZ: number;
  domeBreathY: number;
  domeHeaveY: number;
  rearBackHeaveY: number;
  vatPulse: [number, number, number, number];
  steamRiseY: [number, number];
  steamScale: [number, number];
  steamOpacity: [number, number];
  browPitchX: number;
  mandibleSpread: number;
  acidGlowIntensity: number;

  // Incubating Acid Spitter Egg beside entrance
  eggVisible: boolean;
  eggScaleXZ: number;
  eggScaleY: number;
  eggWobbleX: number;
  eggWobbleZ: number;
  eggGlowIntensity: number;
  eggRingOpacity: number;
  eggRingScale: number;
  hatchFlashOpacity: number;
  hatchFlashScale: number;

  // Upgrading & construction rings
  upgradeRingOpacity: number;
  upgradeRingY: number;
  upgradeRingSpin: number;
  constructRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  groundRingOpacity: number;
}

export function createSpitterDenAnimPose(): SpitterDenAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    bodyScaleXZ: 1,
    bodyScaleY: 1,
    vatsScale: 1,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    portalAndHornsScale: 1,

    domeBreathXZ: 1,
    domeBreathY: 1,
    domeHeaveY: 0,
    rearBackHeaveY: 0,
    vatPulse: [1, 1, 1, 1],
    steamRiseY: [0, 0],
    steamScale: [1, 1],
    steamOpacity: [0, 0],
    browPitchX: 0,
    mandibleSpread: 0,
    acidGlowIntensity: 0.9,

    eggVisible: false,
    eggScaleXZ: 0.01,
    eggScaleY: 0.01,
    eggWobbleX: 0,
    eggWobbleZ: 0,
    eggGlowIntensity: 0,
    eggRingOpacity: 0,
    eggRingScale: 1,
    hatchFlashOpacity: 0,
    hatchFlashScale: 1,

    upgradeRingOpacity: 0,
    upgradeRingY: 18,
    upgradeRingSpin: 0,
    constructRingOpacity: 0,
    constructRingY: 2,
    constructRingScale: 1,
    groundRingOpacity: 0,
  };
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function stageProgress(p: number, start: number, end: number): number {
  if (p <= start) return 0;
  if (p >= end) return 1;
  const u = (p - start) / (end - start);
  return u * u * (3 - 2 * u);
}

function easeOutBack(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const c1 = 1.45;
  const c3 = c1 + 1;
  const t = u - 1;
  return 1 + c3 * t * t * t + c1 * t * t;
}

export function evaluateSpitterDenPose(
  input: SpitterDenAnimInput,
  out: SpitterDenAnimPose
): SpitterDenAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const p = input.isConstructing ? clamp01(input.constructionProgress) : 1;

  // 1. 5-stage progressive construction
  if (input.isConstructing && p < 1) {
    const s1 = stageProgress(p, 0.0, 0.28);
    const s2 = stageProgress(p, 0.18, 0.5);
    const s3 = stageProgress(p, 0.34, 0.72);
    const s4 = stageProgress(p, 0.54, 0.86);
    const s5 = stageProgress(p, 0.74, 1.0);

    out.foundationScaleXZ = 0.2 + 0.8 * s1;
    out.foundationScaleY = Math.max(0.01, s1);
    out.bodyScaleXZ = 0.3 + 0.7 * s2;
    out.bodyScaleY = Math.max(0.001, s2);
    out.vatsScale = Math.max(0.001, easeOutBack(s3));
    out.domeScaleXZ = 0.35 + 0.65 * s4;
    out.domeScaleY = Math.max(0.001, s4);
    out.domeOffsetY = (1 - s4) * -7.0;
    out.portalAndHornsScale = Math.max(0.001, easeOutBack(s5));

    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.88;
    out.constructRingY = 2.0 + p * 34.0;
    out.constructRingScale = 1.08 - p * 0.22;
    out.groundRingOpacity = (1 - p * 0.45) * 0.68;
  } else {
    out.foundationScaleXZ = 1;
    out.foundationScaleY = 1;
    out.bodyScaleXZ = 1;
    out.bodyScaleY = 1;
    out.vatsScale = 1;
    out.domeScaleXZ = 1;
    out.domeScaleY = 1;
    out.domeOffsetY = 0;
    out.portalAndHornsScale = 1;

    out.constructRingOpacity = 0;
    out.constructRingY = 2;
    out.constructRingScale = 1;
    out.groundRingOpacity = 0;
  }

  // 2. Living organic toxic breathing, bubbling acid vats & rising chimney fumes
  const liveFactor = input.isConstructing ? clamp01((p - 0.55) * 2.2) : 1;
  const prod = !input.isConstructing && input.isProducing;
  const prodProg = prod ? clamp01(input.productionProgress) : 0;

  const hasHatch =
    !input.isConstructing &&
    input.hatchElapsed >= 0 &&
    input.hatchElapsed < SPITTER_HATCH_FLASH_DURATION;
  const hatchNorm = hasHatch ? input.hatchElapsed / SPITTER_HATCH_FLASH_DURATION : 1;
  const hatchImpulse = hasHatch ? Math.pow(1 - hatchNorm, 1.5) : 0;

  const freq = prod ? 2.8 + prodProg * 1.1 : 1.65;
  const amp = prod ? 1.45 : 1.0;
  const wave = Math.sin(t * freq + seed) * liveFactor;
  const rearWave = Math.sin(t * freq + seed - 0.75) * liveFactor;

  out.domeBreathXZ = 1 + (wave * 0.04 * amp + hatchImpulse * 0.06);
  out.domeBreathY = 1 + (wave * 0.055 * amp + hatchImpulse * 0.08);
  out.domeHeaveY = wave * 0.9 * amp + hatchImpulse * 1.4;
  out.rearBackHeaveY = rearWave * 0.85 * amp;

  for (let i = 0; i < 4; i++) {
    const vp = Math.sin(t * (freq * 1.15) + seed + i * 1.25);
    out.vatPulse[i] = 1 + vp * 0.095 * amp * liveFactor;
  }

  // Two staggered toxic steam puffs rising from the jagged crown chimney
  for (let si = 0; si < 2; si++) {
    const cyc = (t * 0.52 + seed * 0.3 + si * 0.5) % 1;
    out.steamRiseY[si] = cyc * 14.5;
    out.steamScale[si] = 0.65 + cyc * 1.35;
    out.steamOpacity[si] = Math.sin(cyc * Math.PI) * 0.48 * liveFactor;
  }

  out.browPitchX = Math.sin(t * freq * 0.6 + seed) * 0.055 * amp * liveFactor - hatchImpulse * 0.14;
  out.mandibleSpread =
    (0.03 + 0.05 * (0.5 + 0.5 * Math.sin(t * (prod ? 4.8 : 2.0) + seed))) * amp * liveFactor +
    hatchImpulse * 0.2;
  out.acidGlowIntensity =
    (prod ? 0.92 + prodProg * 0.3 : 0.72) +
    (0.5 + 0.5 * wave) * 0.24 +
    hatchImpulse * 0.6;

  // 3. Incubating Acid Spitter Egg beside the entrance
  if (prod) {
    out.eggVisible = true;
    const growth = 0.46 + 0.64 * Math.pow(prodProg, 0.72);
    const throb = Math.sin(t * (4.0 + prodProg * 7.5) + seed);
    const throbAmp = 0.055 + prodProg * 0.065;
    out.eggScaleXZ = growth * (1 + throb * throbAmp);
    out.eggScaleY = growth * (1 - throb * throbAmp * 0.65);

    const wobbleAmp = 0.04 + prodProg * prodProg * 0.15;
    out.eggWobbleZ = Math.sin(t * (3.5 + prodProg * 8.0) + seed) * wobbleAmp;
    out.eggWobbleX = Math.cos(t * (2.8 + prodProg * 5.8) + seed) * wobbleAmp * 0.65;
    out.eggGlowIntensity = 0.45 + prodProg * 0.55 + (0.5 + 0.5 * throb) * 0.22;
    out.eggRingOpacity = 0.42 + prodProg * 0.36 + (0.5 + 0.5 * throb) * 0.18;
    out.eggRingScale = 0.85 + prodProg * 0.3 + throb * 0.06;
  } else if (hasHatch) {
    out.eggVisible = hatchNorm < 0.65;
    const pop = Math.max(0.01, (1 - hatchNorm / 0.65) * 1.25);
    out.eggScaleXZ = pop * 1.16;
    out.eggScaleY = pop * 0.8;
    out.eggWobbleZ = Math.sin(hatchNorm * 20) * 0.2;
    out.eggWobbleX = 0;
    out.eggGlowIntensity = 1.35 * hatchImpulse;
    out.eggRingOpacity = 0.82 * hatchImpulse;
    out.eggRingScale = 1.0 + hatchNorm * 0.7;
  } else {
    out.eggVisible = false;
    out.eggScaleXZ = 0.01;
    out.eggScaleY = 0.01;
    out.eggWobbleX = 0;
    out.eggWobbleZ = 0;
    out.eggGlowIntensity = 0;
    out.eggRingOpacity = 0;
    out.eggRingScale = 1;
  }

  if (hasHatch) {
    out.hatchFlashOpacity = Math.sin(hatchNorm * Math.PI) * 0.8;
    out.hatchFlashScale = 0.75 + hatchNorm * 1.35;
  } else {
    out.hatchFlashOpacity = 0;
    out.hatchFlashScale = 1;
  }

  // 4. Upgrading forge rings
  if (!input.isConstructing && input.isUpgrading) {
    const upOsc = 0.5 + 0.5 * Math.sin(t * 3.8 + seed);
    out.upgradeRingOpacity = 0.58 + 0.3 * upOsc;
    out.upgradeRingY = 9.0 + ((t * 12.0 + seed * 5.0) % 24.0);
    out.upgradeRingSpin = t * 2.5;
  } else {
    out.upgradeRingOpacity = 0;
    out.upgradeRingY = 18;
    out.upgradeRingSpin = 0;
  }

  return out;
}
