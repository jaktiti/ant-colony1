/**
 * Pure zero-allocation kinematics & incubation animation evaluator for the 3D Soldier Barracks ("Caserne de Soldats 1x1").
 *
 * Covers:
 *  - 5-stage progressive bio-weaving construction (5.0s)
 *  - Living martial breathing & carapace movement at idle (horned dome heaves, ant-head brow snarls,
 *    twin curved front mandible buttresses subtly flex, angry golden eye slits flicker)
 *  - Active Soldier Production Mode + Incubating Soldier Egg beside the entrance:
 *      * Deeper, faster martial breathing & gnashing mandibles on the barracks
 *      * Glowing Soldier Egg nested in a cradle right beside the front gateway: grows smoothly
 *        from 0% -> 100% production progress, throbs with a crimson-amber heartbeat, and wobbles
 *        eagerly right before hatching
 *      * Sharp golden-crimson Hatch Burst flash whenever a soldier hatches (respawn or +1 purchase)
 *  - Upgrading calibration forge rings when personal upgrades are researching
 */

export const SOLDIER_CHAMBER_CONSTRUCTION_DURATION = 5.0;
export const SOLDIER_RESPAWN_DURATION = 8.0;
export const SOLDIER_HATCH_FLASH_DURATION = 0.95;

export interface SoldierChamberAnimInput {
  elapsedTime: number;
  seedOffset: number;
  /** True while actively incubating a soldier ant (unitRespawnTimer > 0 && alive < capacity) */
  isProducing: boolean;
  /** Normalized soldier incubation progress in [0..1] */
  productionProgress: number;
  /** Seconds elapsed since the most recent soldier hatched (-1 if none recently) */
  hatchElapsed: number;
  /** True when researching a personal upgrade (e.g. building regeneration) */
  isUpgrading: boolean;
  /** True while undergoing 5-stage progressive construction */
  isConstructing: boolean;
  /** Normalized construction progress 0..1 */
  constructionProgress: number;
}

export interface SoldierChamberAnimPose {
  // 5-stage progressive construction transforms
  foundationScaleXZ: number;
  foundationScaleY: number;
  drumScaleXZ: number;
  drumScaleY: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  portalScale: number;
  hornsScale: number;

  // Living breathing & martial movement
  domeBreathXZ: number;
  domeBreathY: number;
  domeHeaveY: number;
  browPitchX: number;
  browHeaveY: number;
  mandibleSpread: number;
  fangFlex: number;
  eyeGlowIntensity: number;

  // Incubating Soldier Egg beside the entrance
  eggVisible: boolean;
  eggScaleXZ: number;
  eggScaleY: number;
  eggWobbleX: number;
  eggWobbleZ: number;
  eggGlowIntensity: number;
  eggRingOpacity: number;
  eggRingScale: number;

  // Hatch burst flash
  hatchFlashOpacity: number;
  hatchFlashScale: number;

  // Upgrading calibration forge rings
  upgradeRingOpacity: number;
  upgradeRingY: number;
  upgradeRingSpin: number;

  // Bio-weaving construction rings
  constructRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  groundRingOpacity: number;
}

export function createSoldierChamberAnimPose(): SoldierChamberAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    drumScaleXZ: 1,
    drumScaleY: 1,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    portalScale: 1,
    hornsScale: 1,

    domeBreathXZ: 1,
    domeBreathY: 1,
    domeHeaveY: 0,
    browPitchX: 0,
    browHeaveY: 0,
    mandibleSpread: 0,
    fangFlex: 0,
    eyeGlowIntensity: 1.4,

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

export function evaluateSoldierChamberPose(
  input: SoldierChamberAnimInput,
  out: SoldierChamberAnimPose
): SoldierChamberAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const p = input.isConstructing ? clamp01(input.constructionProgress) : 1;

  // 1. Progressive 5-stage construction
  if (input.isConstructing && p < 1) {
    const s1 = stageProgress(p, 0.0, 0.28);
    const s2 = stageProgress(p, 0.18, 0.5);
    const s3 = stageProgress(p, 0.36, 0.74);
    const s4 = stageProgress(p, 0.58, 0.88);
    const s5 = stageProgress(p, 0.78, 1.0);

    out.foundationScaleXZ = 0.2 + 0.8 * s1;
    out.foundationScaleY = Math.max(0.01, s1);

    out.drumScaleXZ = 0.3 + 0.7 * s2;
    out.drumScaleY = Math.max(0.001, s2);

    out.domeScaleXZ = 0.3 + 0.7 * s3;
    out.domeScaleY = Math.max(0.001, s3);
    out.domeOffsetY = (1 - s3) * -7.5;

    out.portalScale = Math.max(0.001, easeOutBack(s4));
    out.hornsScale = Math.max(0.001, easeOutBack(s5));

    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.88;
    out.constructRingY = 2.0 + p * 33.0;
    out.constructRingScale = 1.08 - p * 0.24;
    out.groundRingOpacity = (1 - p * 0.45) * 0.68;
  } else {
    out.foundationScaleXZ = 1;
    out.foundationScaleY = 1;
    out.drumScaleXZ = 1;
    out.drumScaleY = 1;
    out.domeScaleXZ = 1;
    out.domeScaleY = 1;
    out.domeOffsetY = 0;
    out.portalScale = 1;
    out.hornsScale = 1;

    out.constructRingOpacity = 0;
    out.constructRingY = 2;
    out.constructRingScale = 1;
    out.groundRingOpacity = 0;
  }

  // 2. Living martial breathing & carapace movement (accelerates & intensifies while producing a soldier!)
  const liveFactor = input.isConstructing ? clamp01((p - 0.55) * 2.2) : 1;
  const prod = !input.isConstructing && input.isProducing;
  const prodProg = prod ? clamp01(input.productionProgress) : 0;

  const hasHatchBurst =
    !input.isConstructing &&
    input.hatchElapsed >= 0 &&
    input.hatchElapsed < SOLDIER_HATCH_FLASH_DURATION;
  const hatchNorm = hasHatchBurst ? input.hatchElapsed / SOLDIER_HATCH_FLASH_DURATION : 1;
  const hatchImpulse = hasHatchBurst ? Math.pow(1 - hatchNorm, 1.5) : 0;

  const breathFreq = prod ? 3.2 + prodProg * 1.4 : 1.75;
  const breathAmp = prod ? 1.55 : 1.0;
  const breathWave = Math.sin(t * breathFreq + seed) * liveFactor;
  const secondaryWave = Math.sin(t * (breathFreq * 0.5) + seed * 1.3) * liveFactor;

  out.domeBreathXZ = 1 + (breathWave * 0.042 * breathAmp + hatchImpulse * 0.07);
  out.domeBreathY = 1 + (breathWave * 0.055 * breathAmp + hatchImpulse * 0.09);
  out.domeHeaveY = breathWave * 0.85 * breathAmp + hatchImpulse * 1.6;

  // Fierce front ant-head brow snarls / breathes & twin curved mandibles flex menacingly
  out.browPitchX = secondaryWave * 0.055 * breathAmp - hatchImpulse * 0.14;
  out.browHeaveY = breathWave * 0.5 * breathAmp;

  const mandibleTwitch = Math.sin(t * (prod ? 5.2 : 2.1) + seed * 2.1);
  out.mandibleSpread =
    (0.035 + 0.055 * (0.5 + 0.5 * mandibleTwitch)) * breathAmp * liveFactor + hatchImpulse * 0.22;
  out.fangFlex = Math.sin(t * (prod ? 6.4 : 2.6) + seed) * 0.08 * breathAmp * liveFactor;

  // Angry glowing golden-amber eye slits burn hotter while incubating or hatching
  const eyeFlicker = 0.5 + 0.5 * Math.sin(t * (prod ? 5.5 : 2.4) + seed);
  out.eyeGlowIntensity =
    (prod ? 1.55 + prodProg * 0.45 : 1.15) + eyeFlicker * (prod ? 0.48 : 0.25) + hatchImpulse * 0.9;

  // 3. Incubating Soldier Egg right beside the entrance
  if (prod) {
    out.eggVisible = true;
    const growth = 0.46 + 0.64 * Math.pow(prodProg, 0.72);
    const throbFreq = 4.2 + prodProg * 7.8;
    const throb = Math.sin(t * throbFreq + seed);
    const throbAmp = 0.055 + prodProg * 0.065;

    out.eggScaleXZ = growth * (1 + throb * throbAmp);
    out.eggScaleY = growth * (1 - throb * throbAmp * 0.65);

    // Egg gently rocks early and wiggles eagerly right before hatching
    const wobbleAmp = 0.04 + prodProg * prodProg * 0.16;
    out.eggWobbleZ = Math.sin(t * (3.6 + prodProg * 8.5) + seed) * wobbleAmp;
    out.eggWobbleX = Math.cos(t * (2.9 + prodProg * 6.0) + seed) * wobbleAmp * 0.65;

    out.eggGlowIntensity = 0.42 + prodProg * 0.58 + (0.5 + 0.5 * throb) * 0.22;
    out.eggRingOpacity = 0.42 + prodProg * 0.36 + (0.5 + 0.5 * throb) * 0.18;
    out.eggRingScale = 0.85 + prodProg * 0.3 + throb * 0.06;
  } else if (hasHatchBurst) {
    // Brief shell pop & fade right when a soldier hatches (also triggers on +1 Soldat purchase!)
    out.eggVisible = hatchNorm < 0.65;
    const pop = Math.max(0.01, (1 - hatchNorm / 0.65) * 1.25);
    out.eggScaleXZ = pop * 1.18;
    out.eggScaleY = pop * 0.78;
    out.eggWobbleZ = Math.sin(hatchNorm * 22) * 0.22;
    out.eggWobbleX = 0;
    out.eggGlowIntensity = 1.45 * hatchImpulse;
    out.eggRingOpacity = 0.85 * hatchImpulse;
    out.eggRingScale = 1.0 + hatchNorm * 0.75;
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

  // Hatch burst aura flash
  if (hasHatchBurst) {
    out.hatchFlashOpacity = Math.sin(hatchNorm * Math.PI) * 0.82;
    out.hatchFlashScale = 0.75 + hatchNorm * 1.35;
  } else {
    out.hatchFlashOpacity = 0;
    out.hatchFlashScale = 1;
  }

  // 4. Upgrading calibration forge rings
  if (!input.isConstructing && input.isUpgrading) {
    const upOsc = 0.5 + 0.5 * Math.sin(t * 3.8 + seed);
    out.upgradeRingOpacity = 0.58 + 0.3 * upOsc;
    out.upgradeRingY = 9.0 + ((t * 12.0 + seed * 5.0) % 23.0);
    out.upgradeRingSpin = t * 2.5;
  } else {
    out.upgradeRingOpacity = 0;
    out.upgradeRingY = 18;
    out.upgradeRingSpin = 0;
  }

  return out;
}
