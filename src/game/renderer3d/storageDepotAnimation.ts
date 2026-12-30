/**
 * Pure zero-allocation kinematics & breathing animation evaluator for the 3D Storage Facility ("Grenier de Stockage").
 *
 * Covers:
 *  - 5-stage progressive bio-weaving construction (5.0s)
 *  - Living organic breathing animation ("comme s'il respirait"):
 *      * 3 massive honeycomb-amber nectar sacs rhythmically expanding & contracting (phase-staggered)
 *      * Central spiked carapace cap & rear dorsal cascade gently heaving up/down with each breath
 *      * Twin tall ribbed silos flexing subtly
 *      * Front curved mandible claws gripping & breathing around the vault door
 *      * Side timber pulley crane boom swaying & hanging nectar bucket swinging in rhythm
 *      * Warm honey-amber nectar glow pulsing (and dimming smoothly when high-tier upkeep is paused)
 *  - Upgrading calibration forge rings when personal upgrades are researching
 */

export const STORAGE_CONSTRUCTION_DURATION = 5.0;

export interface StorageDepotAnimInput {
  elapsedTime: number;
  seedOffset: number;
  /** Fill ratio 0..1 of colony food storage (richer nectar glow as colony fills) */
  fillRatio: number;
  /** True if tier 5-7 wave upkeep wasn't met (dims nectar glow slightly) */
  isUpkeepPaused: boolean;
  /** True when researching a personal upgrade (storage workers / capacity / regen) */
  isUpgrading: boolean;
  /** True while undergoing 5-stage progressive construction */
  isConstructing: boolean;
  /** Normalized construction progress 0..1 */
  constructionProgress: number;
}

export interface StorageDepotAnimPose {
  // 5-stage progressive construction transforms
  foundationScaleXZ: number;
  foundationScaleY: number;
  silosScaleXZ: number;
  silosScaleY: number;
  silosOffsetY: number;
  sacsScale: number;
  crownScaleXZ: number;
  crownScaleY: number;
  crownOffsetY: number;
  craneScale: number;

  // Living breathing animation ("respiration")
  sacBreathXZ: [number, number, number];
  sacBreathY: [number, number, number];
  crownHeaveY: number;
  crownTiltZ: number;
  siloBreathXZ: number;
  mandibleFlex: number;
  craneSwayZ: number;
  bucketSwingX: number;
  bucketSwingZ: number;
  bucketBobY: number;
  nectarGlowIntensity: number;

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

export function createStorageDepotAnimPose(): StorageDepotAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    silosScaleXZ: 1,
    silosScaleY: 1,
    silosOffsetY: 0,
    sacsScale: 1,
    crownScaleXZ: 1,
    crownScaleY: 1,
    crownOffsetY: 0,
    craneScale: 1,

    sacBreathXZ: [1, 1, 1],
    sacBreathY: [1, 1, 1],
    crownHeaveY: 0,
    crownTiltZ: 0,
    siloBreathXZ: 1,
    mandibleFlex: 0,
    craneSwayZ: 0,
    bucketSwingX: 0,
    bucketSwingZ: 0,
    bucketBobY: 0,
    nectarGlowIntensity: 1.25,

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

export function evaluateStorageDepotPose(
  input: StorageDepotAnimInput,
  out: StorageDepotAnimPose
): StorageDepotAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const p = input.isConstructing ? clamp01(input.constructionProgress) : 1;

  // 1. Progressive 5-stage construction
  if (input.isConstructing && p < 1) {
    const s1 = stageProgress(p, 0.0, 0.28);
    const s2 = stageProgress(p, 0.18, 0.52);
    const s3 = stageProgress(p, 0.36, 0.74);
    const s4 = stageProgress(p, 0.58, 0.88);
    const s5 = stageProgress(p, 0.76, 1.0);

    out.foundationScaleXZ = 0.2 + 0.8 * s1;
    out.foundationScaleY = Math.max(0.01, s1);

    out.silosScaleXZ = 0.3 + 0.7 * s2;
    out.silosScaleY = Math.max(0.001, s2);
    out.silosOffsetY = (1 - s2) * -8.0;

    out.sacsScale = Math.max(0.001, easeOutBack(s3));

    out.crownScaleXZ = 0.35 + 0.65 * s4;
    out.crownScaleY = Math.max(0.001, s4);
    out.crownOffsetY = (1 - s4) * 10.0;

    out.craneScale = Math.max(0.001, easeOutBack(s5));

    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.88;
    out.constructRingY = 2.0 + p * 34.0;
    out.constructRingScale = 1.06 - p * 0.22;
    out.groundRingOpacity = (1 - p * 0.45) * 0.68;
  } else {
    out.foundationScaleXZ = 1;
    out.foundationScaleY = 1;
    out.silosScaleXZ = 1;
    out.silosScaleY = 1;
    out.silosOffsetY = 0;
    out.sacsScale = 1;
    out.crownScaleXZ = 1;
    out.crownScaleY = 1;
    out.crownOffsetY = 0;
    out.craneScale = 1;

    out.constructRingOpacity = 0;
    out.constructRingY = 2;
    out.constructRingScale = 1;
    out.groundRingOpacity = 0;
  }

  // 2. Organic living breathing cycle ("comme s'il respirait")
  const liveFactor = input.isConstructing ? clamp01((p - 0.5) * 2) : 1;
  const breathRate = input.isUpgrading ? 2.35 : 1.55;
  const breathAmp = input.isUpkeepPaused ? 0.55 : input.isUpgrading ? 1.25 : 1.0;

  // Primary deep organic breath + gentle secondary swell
  const baseBreath = Math.sin(t * breathRate + seed);
  const subBreath = Math.sin(t * breathRate * 2.0 + seed * 0.7) * 0.16;
  const breath = (baseBreath + subBreath) * liveFactor * breathAmp;

  // 3 giant honeycomb nectar bladders breathe with subtle peristaltic phase stagger
  for (let i = 0; i < 3; i++) {
    const phase = t * breathRate + seed + i * 0.62;
    const wave = (Math.sin(phase) + Math.sin(phase * 2.0) * 0.15) * liveFactor * breathAmp;
    out.sacBreathXZ[i] = 1 + wave * 0.082;
    out.sacBreathY[i] = 1 + wave * 0.064;
  }

  // Spiked central carapace cap & dorsal cascade heave noticeably with every inhale/exhale
  out.crownHeaveY = breath * 1.15;
  out.crownTiltZ = Math.sin(t * breathRate * 0.5 + seed) * 0.026 * liveFactor * breathAmp;
  out.siloBreathXZ = 1 + breath * 0.028;

  // Curved front vault-door claws gently flex open/closed with each breath
  out.mandibleFlex = breath * 0.055;

  // Side timber pulley crane gently creaks & hanging nectar bucket sways organically
  out.craneSwayZ = Math.sin(t * breathRate + seed - 0.45) * 0.055 * liveFactor;
  out.bucketSwingX = Math.sin(t * (breathRate * 1.15) + seed + 0.3) * 0.14 * liveFactor;
  out.bucketSwingZ = Math.cos(t * (breathRate * 0.85) + seed) * 0.11 * liveFactor;
  out.bucketBobY = Math.sin(t * breathRate + seed - 0.6) * 0.85 * liveFactor;

  // Warm molten-amber honeycomb nectar glow (scales subtly with fill & breathing; dimmed when paused)
  const fill = clamp01(input.fillRatio);
  if (input.isUpkeepPaused) {
    out.nectarGlowIntensity = 0.28 + 0.06 * Math.sin(t * 1.2 + seed);
  } else {
    const upgradeBoost = input.isUpgrading ? 0.18 : 0;
    out.nectarGlowIntensity =
      0.68 + fill * 0.22 + upgradeBoost + 0.18 * (0.5 + 0.5 * baseBreath) * liveFactor;
  }

  // 3. Upgrading calibration forge rings
  if (!input.isConstructing && input.isUpgrading) {
    const upOsc = 0.5 + 0.5 * Math.sin(t * 3.8 + seed);
    out.upgradeRingOpacity = 0.58 + 0.3 * upOsc;
    out.upgradeRingY = 10.0 + ((t * 12.0 + seed * 5.0) % 24.0);
    out.upgradeRingSpin = t * 2.5;
  } else {
    out.upgradeRingOpacity = 0;
    out.upgradeRingY = 18;
    out.upgradeRingSpin = 0;
  }

  return out;
}
