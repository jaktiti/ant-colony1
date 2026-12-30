/**
 * Pure Procedural Kinematics for the 3D Defensive Turret ("Tourelle de Défense")
 *
 * Drives:
 *  - Progressive 4.5-second 5-stage bio-construction animation (`isConstructing`, `constructionProgress`):
 *    1. Stage 1 (0.00 -> 0.28): Clay-stone masonry foundation & 4 arched tunnel portals emerge
 *    2. Stage 2 (0.18 -> 0.48): 4 diagonal forged-chitin spiked buttress fins lock around base
 *    3. Stage 3 (0.36 -> 0.70): Tapered central tower shaft, serrated spine ribs & 5-tier amber vents rise
 *    4. Stage 4 (0.58 -> 0.88): Hooded armored turret head, crescent cheek shields & rear amber bio-sacs assemble
 *    5. Stage 5 (0.76 -> 1.00): Ribbed organic bio-cannon barrel extends & muzzle pincers flare ready
 *  - Smooth left-to-right sentry sweep with natural dwell pauses when idle
 *  - Shortest-angle target lock-on when tracking/firing at an enemy
 *  - Crisp cannon barrel recoil, upward head pitch kick, articulated muzzle pincer snap,
 *    rear amber bio-sac surge glow, and golden-amber muzzle flash on attack
 *
 * Zero-allocation design: mutates a caller-provided TurretAnimPose in place.
 */

export const TURRET_CONSTRUCTION_DURATION = 4.5;
export const TURRET_ATTACK_DURATION = 0.56;
export const TURRET_MUZZLE_FLASH_DURATION = 0.2;
export const TURRET_SUPPORT_FLASH_DURATION = 0.62;
export const TURRET_IDLE_SWEEP_MAX_RAD = 0.92; // ~53 deg each side (~106 deg total left-right arc)
export const TURRET_IDLE_SWEEP_PERIOD = 7.4;   // seconds per full left -> dwell -> right -> dwell cycle

export interface TurretAnimInput {
  elapsedTime: number;
  dt: number;
  seedOffset: number;
  hasTarget: boolean;
  targetYaw: number;
  currentYaw: number;
  attackElapsed: number; // < 0 when idle/no recent shot
  isUpgrading: boolean;
  isConstructing?: boolean;
  constructionProgress?: number; // [0..1]
  isSupported?: boolean;         // Linked to an adjacent Support Bastion
  isSupportActive?: boolean;     // True only when the linked Support Bastion has fuel (internalFood > 0) & is built
  supportAbsorbElapsed?: number; // < 0 when no recent damage absorbed on this turret
}

export interface TurretAnimPose {
  // Progressive 5-stage construction channels
  foundationScaleXZ: number;
  foundationScaleY: number;
  buttressScale: number;
  buttressOffsetY: number;
  towerScaleXZ: number;
  towerScaleY: number;
  towerOffsetY: number;
  headScale: number;
  headOffsetY: number;
  barrelScale: number;
  barrelConstructOffsetX: number;
  constructRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  groundRingOpacity: number;

  // Combat & idle sentry channels
  headYaw: number;
  headPitch: number;
  barrelRecoilX: number;
  jawSpread: number;
  feelerSway: number;
  sacPulseScale: number;
  sacGlowIntensity: number;
  ventGlowIntensity: number;
  muzzleFlashScale: number;
  muzzleFlashOpacity: number;

  // Turret upgrade calibration animation channels
  upgradeRingOpacity: number;
  upgradeRingY: number;
  upgradeRingSpin: number;
  upgradePulse: number;
  upgradeHeadTuckY: number;

  // Active Support Bastion fortified bonus animation channels
  supportAuraOpacity: number;
  supportRingSpin: number;
  supportVeinGlow: number;
  supportShieldFlashOpacity: number;
  supportShieldScale: number;
}

export function createTurretAnimPose(): TurretAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    buttressScale: 1,
    buttressOffsetY: 0,
    towerScaleXZ: 1,
    towerScaleY: 1,
    towerOffsetY: 0,
    headScale: 1,
    headOffsetY: 0,
    barrelScale: 1,
    barrelConstructOffsetX: 0,
    constructRingOpacity: 0,
    constructRingY: 0,
    constructRingScale: 1,
    groundRingOpacity: 0,
    headYaw: 0,
    headPitch: 0,
    barrelRecoilX: 0,
    jawSpread: 0.06,
    feelerSway: 0,
    sacPulseScale: 1,
    sacGlowIntensity: 0.85,
    ventGlowIntensity: 0.85,
    muzzleFlashScale: 0,
    muzzleFlashOpacity: 0,
    upgradeRingOpacity: 0,
    upgradeRingY: 10,
    upgradeRingSpin: 0,
    upgradePulse: 0,
    upgradeHeadTuckY: 0,
    supportAuraOpacity: 0,
    supportRingSpin: 0,
    supportVeinGlow: 0,
    supportShieldFlashOpacity: 0,
    supportShieldScale: 1,
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smootherstep(u: number): number {
  const t = clamp(u, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function stageProgress(p: number, start: number, end: number): number {
  return smootherstep((p - start) / Math.max(0.001, end - start));
}

function easeOutBack(u: number): number {
  const t = clamp(u, 0, 1);
  const c1 = 1.25;
  const c3 = c1 + 1;
  const k = t - 1;
  return 1 + c3 * k * k * k + c1 * k * k;
}

/**
 * Wraps an angular delta into [-PI, PI] for shortest-arc yaw interpolation.
 */
export function wrapAngleDelta(delta: number): number {
  let d = delta % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Computes the idle sentry patrol yaw: sweeps smoothly from left (-max) to right (+max)
 * with watchful scanning pauses at each extreme.
 */
export function computeTurretIdleSweepYaw(elapsedTime: number, seedOffset: number): number {
  const rawPhase = ((elapsedTime + seedOffset) / TURRET_IDLE_SWEEP_PERIOD) % 1;
  const phase = rawPhase < 0 ? rawPhase + 1 : rawPhase;

  let sweepNorm = 0;
  if (phase < 0.36) {
    // Sweep smoothly left -> right
    sweepNorm = -1 + 2 * smootherstep(phase / 0.36);
  } else if (phase < 0.5) {
    // Right dwell scan pause
    const dwell = (phase - 0.36) / 0.14;
    sweepNorm = 1 - 0.025 * Math.sin(dwell * Math.PI);
  } else if (phase < 0.86) {
    // Sweep smoothly right -> left
    sweepNorm = 1 - 2 * smootherstep((phase - 0.5) / 0.36);
  } else {
    // Left dwell scan pause
    const dwell = (phase - 0.86) / 0.14;
    sweepNorm = -1 + 0.025 * Math.sin(dwell * Math.PI);
  }

  return sweepNorm * TURRET_IDLE_SWEEP_MAX_RAD;
}

/**
 * Evaluates full turret construction stages, head, barrel, pincer jaws, rear bio-sacs,
 * tower vents, muzzle flash, upgrading forge rings, and active-support fortification pose.
 */
export function evaluateTurretPose(input: TurretAnimInput, out: TurretAnimPose): TurretAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const dt = clamp(input.dt, 0, 0.1);
  const cp = input.isConstructing ? clamp(input.constructionProgress ?? 0, 0, 1) : 1;

  // ---------------------------------------------------------------------------
  // A. PROGRESSIVE 5-STAGE CONSTRUCTION PHASE
  // ---------------------------------------------------------------------------
  if (input.isConstructing && cp < 1) {
    const s1 = stageProgress(cp, 0.0, 0.28);
    const s2 = stageProgress(cp, 0.18, 0.48);
    const s3 = stageProgress(cp, 0.36, 0.70);
    const s4 = stageProgress(cp, 0.58, 0.88);
    const s5 = stageProgress(cp, 0.76, 1.0);

    out.foundationScaleXZ = 0.42 + 0.58 * easeOutBack(s1);
    out.foundationScaleY = 0.03 + 0.97 * s1;

    out.buttressScale = s2 > 0.002 ? easeOutBack(s2) : 0;
    out.buttressOffsetY = (1 - s2) * -5.2;

    out.towerScaleXZ = s3 > 0.002 ? 0.68 + 0.32 * s3 : 0;
    out.towerScaleY = s3 > 0.002 ? 0.03 + 0.97 * easeOutBack(s3) : 0;
    out.towerOffsetY = (1 - s3) * -6.5;

    out.headScale = s4 > 0.002 ? easeOutBack(s4) : 0;
    out.headOffsetY = (1 - s4) * -8.5;

    out.barrelScale = s5 > 0.002 ? 0.04 + 0.96 * easeOutBack(s5) : 0;
    out.barrelConstructOffsetX = (1 - s5) * -9.5;

    // Bio-weaving rising scanner ring & golden ground sigil
    out.constructRingY = 2.0 + cp * 42.0;
    out.constructRingScale = 1.06 - cp * 0.32;
    out.constructRingOpacity = clamp(Math.sin(cp * Math.PI) * 0.88 + 0.12 * (1 - cp), 0, 1);
    out.groundRingOpacity = clamp((1 - cp * 0.62) * (0.58 + 0.22 * Math.sin(t * 7.2 + seed)), 0, 1);

    // Subtle calibration boot-up sweep & readiness mandible flare at end of build
    const flarePhase = clamp((cp - 0.84) / 0.16, 0, 1);
    out.headYaw = input.currentYaw + Math.sin(s4 * Math.PI) * 0.22 * (dt > 0 ? 1 : 0);
    out.headPitch = (1 - s4) * -0.22;
    out.barrelRecoilX = 0;
    out.jawSpread = 0.05 + 0.46 * Math.sin(flarePhase * Math.PI);
    out.feelerSway = 0.12 * Math.sin(flarePhase * Math.PI);
    out.sacPulseScale = 0.82 + 0.18 * s4 + 0.1 * Math.sin(flarePhase * Math.PI);
    out.ventGlowIntensity = s3 * (0.35 + 0.95 * s3);
    out.sacGlowIntensity = s4 * (0.4 + 1.25 * s5);
    out.muzzleFlashScale = 0;
    out.muzzleFlashOpacity = 0;
    out.upgradeRingOpacity = 0;
    out.upgradeRingY = 10;
    out.upgradeRingSpin = 0;
    out.upgradePulse = 0;
    out.upgradeHeadTuckY = 0;
    out.supportAuraOpacity = 0;
    out.supportRingSpin = 0;
    out.supportVeinGlow = 0;
    out.supportShieldFlashOpacity = 0;
    out.supportShieldScale = 1;
    return out;
  }

  // Completed turret: all construction tiers locked at full scale & construction rings hidden
  out.foundationScaleXZ = 1;
  out.foundationScaleY = 1;
  out.buttressScale = 1;
  out.buttressOffsetY = 0;
  out.towerScaleXZ = 1;
  out.towerScaleY = 1;
  out.towerOffsetY = 0;
  out.headScale = 1;
  out.headOffsetY = 0;
  out.barrelScale = 1;
  out.barrelConstructOffsetX = 0;
  out.constructRingOpacity = 0;
  out.constructRingY = 0;
  out.constructRingScale = 1;
  out.groundRingOpacity = 0;

  // ---------------------------------------------------------------------------
  // B. ACTIVE SENTRY SWEEP, UPGRADE CALIBRATION & COMBAT RECOIL PHASE
  // ---------------------------------------------------------------------------
  const isAttacking =
    !input.isUpgrading && input.attackElapsed >= 0 && input.attackElapsed < TURRET_ATTACK_DURATION;

  // 1. Head Yaw: lock onto target when present/firing, slow calibration rotation when upgrading, else smooth sweep
  const desiredYaw = input.isUpgrading
    ? Math.sin(t * 1.15 + seed) * 0.45
    : input.hasTarget || isAttacking
      ? input.targetYaw
      : computeTurretIdleSweepYaw(t, seed);

  const yawDelta = wrapAngleDelta(desiredYaw - input.currentYaw);
  const turnSpeed = input.hasTarget || isAttacking ? 12.0 : input.isUpgrading ? 3.2 : 4.6;
  const blend = dt > 0 ? 1 - Math.exp(-turnSpeed * dt) : 0;
  out.headYaw = input.currentYaw + yawDelta * blend;

  // 2. Idle organic breathing
  const breath = Math.sin(t * 2.5 + seed);
  let recoil = 0;
  let jawFlare = 0;
  let flashScale = 0;
  let flashOpacity = 0;

  // 3. Attack Recoil, Pincer Snap & Muzzle Flash
  if (isAttacking) {
    const p = clamp(input.attackElapsed / TURRET_ATTACK_DURATION, 0, 1);

    // Sharp punch peaking around p = 0.12, followed by smooth hydraulic damping
    if (p < 0.12) {
      recoil = Math.sin((p / 0.12) * Math.PI * 0.5);
    } else {
      const rec = (p - 0.12) / 0.88;
      recoil = Math.pow(1 - rec, 1.9);
    }

    // Muzzle pincer mandibles snap wide open as bolt exits, then clamp back shut
    if (p < 0.16) {
      jawFlare = Math.sin((p / 0.16) * Math.PI * 0.5);
    } else {
      const rec = (p - 0.16) / 0.84;
      jawFlare = Math.pow(1 - rec, 1.55);
    }

    // Golden-amber muzzle flash bloom over first ~0.20s
    if (input.attackElapsed < TURRET_MUZZLE_FLASH_DURATION) {
      const fp = clamp(input.attackElapsed / TURRET_MUZZLE_FLASH_DURATION, 0, 1);
      const bloom = Math.sin(Math.min(1, fp * 3.8) * Math.PI * 0.5);
      const fade = (1 - fp) * (1 - fp);
      flashScale = 0.45 + 1.15 * bloom * (1 - fp * 0.25);
      flashOpacity = clamp(bloom * fade * 1.25, 0, 1);
    }
  }

  // 4. Upgrading Calibration Stance & Ascending Forge Rings
  let upgradeRingOpacity = 0;
  let upgradeRingY = 10;
  let upgradeRingSpin = 0;
  let upgradePulse = 0;
  let upgradeHeadTuckY = 0;
  let upgradePitch = 0;
  let upgradeJawPulse = 0;

  if (input.isUpgrading) {
    const cycle = ((t * 0.68 + seed * 0.19) % 1 + 1) % 1;
    upgradeRingY = 7.0 + cycle * 35.0;
    upgradeRingOpacity = clamp(0.38 + Math.sin(cycle * Math.PI) * 0.58, 0, 1);
    upgradeRingSpin = t * 3.2 + seed;
    upgradePulse = 0.5 + 0.5 * Math.sin(t * 6.2 + seed);
    // Hydraulic forge compression & rhythmic calibration nod
    upgradeHeadTuckY = -2.2 + 0.65 * Math.sin(t * 4.4 + seed);
    upgradePitch = -0.14 + 0.05 * Math.sin(t * 3.1 + seed);
    upgradeJawPulse = 0.16 * (0.5 + 0.5 * Math.sin(t * 5.6 + seed));
  }

  out.upgradeRingOpacity = upgradeRingOpacity;
  out.upgradeRingY = upgradeRingY;
  out.upgradeRingSpin = upgradeRingSpin;
  out.upgradePulse = upgradePulse;
  out.upgradeHeadTuckY = upgradeHeadTuckY;

  // 5. Active Support Bastion Fortification Extra Animation + Shield Absorb Deflect Flash
  const isActivelySupported = Boolean(input.isSupported && input.isSupportActive);
  let supportAuraOpacity = 0;
  let supportRingSpin = 0;
  let supportVeinGlow = 0;
  let supportShieldFlashOpacity = 0;
  let supportShieldScale = 1;

  if (isActivelySupported) {
    const harmonic = 0.5 + 0.5 * Math.sin(t * 2.8 + seed);
    supportAuraOpacity = 0.34 + 0.24 * harmonic;
    supportRingSpin = t * 1.45 + seed;
    supportVeinGlow = 0.85 + 0.45 * harmonic;
  }

  const absorbElapsed = input.supportAbsorbElapsed ?? -1;
  if (absorbElapsed >= 0 && absorbElapsed < TURRET_SUPPORT_FLASH_DURATION) {
    const sp = clamp(absorbElapsed / TURRET_SUPPORT_FLASH_DURATION, 0, 1);
    supportShieldFlashOpacity = clamp(Math.sin(sp * Math.PI) * 0.92 * (1 - sp * 0.28), 0, 1);
    supportShieldScale = 0.94 + smootherstep(sp) * 0.28;
    supportVeinGlow += supportShieldFlashOpacity * 1.25;
  }

  out.supportAuraOpacity = supportAuraOpacity;
  out.supportRingSpin = supportRingSpin;
  out.supportVeinGlow = supportVeinGlow;
  out.supportShieldFlashOpacity = supportShieldFlashOpacity;
  out.supportShieldScale = supportShieldScale;

  out.barrelRecoilX = recoil > 0 ? -5.4 * recoil : input.isUpgrading ? -1.4 - 0.55 * upgradePulse : 0;
  out.headPitch = 0.135 * recoil + 0.014 * breath + upgradePitch;
  out.jawSpread = 0.06 + 0.032 * breath + 0.54 * jawFlare + upgradeJawPulse;
  out.feelerSway = 0.08 * Math.sin(t * 3.4 + seed) + 0.26 * recoil + (isActivelySupported ? 0.04 * Math.sin(t * 5.2 + seed) : 0);

  // 6. Rear amber bio-sacs & tower louver vents glow (boosted rhythmically when upgrading or actively supported!)
  const supportBoost = isActivelySupported ? 0.28 + 0.18 * Math.sin(t * 2.8 + seed) : 0;
  const upgradeBoost = input.isUpgrading ? 0.55 + 0.65 * upgradePulse : 0;
  out.sacPulseScale =
    1 +
    0.042 * breath +
    0.17 * recoil +
    (input.isUpgrading ? 0.065 * upgradePulse : 0) +
    (isActivelySupported ? 0.025 * Math.sin(t * 2.8 + seed) : 0);
  out.sacGlowIntensity = 0.88 + 0.2 * breath + 2.15 * recoil + upgradeBoost + supportBoost;
  out.ventGlowIntensity = 0.82 + 0.16 * Math.sin(t * 2.1 + seed) + 1.35 * recoil + upgradeBoost * 1.1 + supportBoost;

  out.muzzleFlashScale = flashScale;
  out.muzzleFlashOpacity = flashOpacity;

  return out;
}
