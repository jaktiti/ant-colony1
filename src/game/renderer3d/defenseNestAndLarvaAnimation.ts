/**
 * Pure, zero-allocation animation evaluators for:
 *  - Defense Nest ("Nid de Défense", 1x1) matching 1798628080042_b5bdc8fb.jpg
 *  - Explosive Larva / Chancre ("Larve Explosive", temp_guard) matching 1798628078013_9c156010.jpg
 */

export const DEFENSE_NEST_CONSTRUCTION_DURATION = 4.5;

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

// ============================================================================
// 1. DEFENSE NEST ("NID DE DÉFENSE", 1x1) ANIMATION POSE
// ============================================================================

export interface DefenseNestAnimInput {
  elapsedTime: number;
  seedOffset: number;
  guardCount: number;
  maxGuards: number;
  spawnProgress: number; // 0..1 while regenerating next larva
  hatchElapsed: number; // seconds since larva spawned, or < 0
  hasSlowUpgrade: boolean;
  isUpgrading: boolean;
  isConstructing: boolean;
  constructionProgress: number; // 0..1
}

export interface DefenseNestAnimPose {
  // 5-stage progressive build transforms
  foundationScaleXZ: number;
  foundationScaleY: number;
  vatsScale: number;
  drumScaleXZ: number;
  drumScaleY: number;
  domeScaleXZ: number;
  domeScaleY: number;
  domeOffsetY: number;
  portalScale: number;

  // Living breathing, glowing amber egg-bay bulbs & mortar crown readiness
  domeBreathXZ: number;
  domeBreathY: number;
  domeHeaveY: number;
  sacPulse: [number, number, number, number, number, number];
  amberGlowIntensity: number;
  browPitchZ: number;
  mandibleSpread: number;

  // Subtle chimney heat/mucus mist vapor
  chimneySteamRiseY: number;
  chimneySteamScale: number;
  chimneySteamOpacity: number;

  // Larva hatch burst flash at front gateway
  hatchFlashScale: number;
  hatchFlashOpacity: number;

  // Slow aura, upgrading & construction rings (all XZ-plane crisp rings)
  slowAuraScale: number;
  slowAuraOpacity: number;
  upgradeRingY: number;
  upgradeRingOpacity: number;
  constructRingY: number;
  constructRingScale: number;
  constructRingOpacity: number;
  groundRingOpacity: number;
}

export function createDefenseNestAnimPose(): DefenseNestAnimPose {
  return {
    foundationScaleXZ: 1,
    foundationScaleY: 1,
    vatsScale: 1,
    drumScaleXZ: 1,
    drumScaleY: 1,
    domeScaleXZ: 1,
    domeScaleY: 1,
    domeOffsetY: 0,
    portalScale: 1,
    domeBreathXZ: 1,
    domeBreathY: 1,
    domeHeaveY: 0,
    sacPulse: [1, 1, 1, 1, 1, 1],
    amberGlowIntensity: 0.95,
    browPitchZ: 0,
    mandibleSpread: 0,
    chimneySteamRiseY: 0,
    chimneySteamScale: 0.6,
    chimneySteamOpacity: 0,
    hatchFlashScale: 1,
    hatchFlashOpacity: 0,
    slowAuraScale: 1,
    slowAuraOpacity: 0,
    upgradeRingY: 4,
    upgradeRingOpacity: 0,
    constructRingY: 2,
    constructRingScale: 1,
    constructRingOpacity: 0,
    groundRingOpacity: 0,
  };
}

export function evaluateDefenseNestPose(
  input: DefenseNestAnimInput,
  out: DefenseNestAnimPose
): DefenseNestAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;

  if (input.isConstructing) {
    const p = clamp01(input.constructionProgress);
    const s1 = easeOutCubic(p / 0.22);
    const s2 = easeOutBack((p - 0.16) / 0.22);
    const s3 = easeOutCubic((p - 0.34) / 0.24);
    const s4 = easeOutCubic((p - 0.54) / 0.26);
    const s5 = easeOutBack((p - 0.76) / 0.24);

    out.foundationScaleXZ = 0.22 + s1 * 0.78;
    out.foundationScaleY = 0.08 + s1 * 0.92;
    out.vatsScale = p > 0.16 ? clamp01(s2) : 0;
    out.drumScaleXZ = p > 0.34 ? 0.32 + s3 * 0.68 : 0;
    out.drumScaleY = p > 0.34 ? 0.14 + s3 * 0.86 : 0;
    out.domeScaleXZ = p > 0.54 ? 0.3 + s4 * 0.7 : 0;
    out.domeScaleY = p > 0.54 ? 0.12 + s4 * 0.88 : 0;
    out.domeOffsetY = (1 - s4) * -10.5;
    out.portalScale = p > 0.76 ? clamp01(s5) : 0;

    out.domeBreathXZ = 1;
    out.domeBreathY = 1;
    out.domeHeaveY = 0;
    for (let i = 0; i < 6; i++) out.sacPulse[i] = 1;
    out.amberGlowIntensity = 0.38 + p * 0.52;
    out.browPitchZ = 0;
    out.mandibleSpread = 0;
    out.chimneySteamRiseY = 0;
    out.chimneySteamScale = 0;
    out.chimneySteamOpacity = 0;
    out.hatchFlashScale = 1;
    out.hatchFlashOpacity = 0;
    out.slowAuraScale = 1;
    out.slowAuraOpacity = 0;
    out.upgradeRingY = 4;
    out.upgradeRingOpacity = 0;

    out.constructRingY = 2.0 + p * 30.0;
    out.constructRingScale = 1.04 - p * 0.2;
    out.constructRingOpacity = Math.sin(p * Math.PI) * 0.64;
    out.groundRingOpacity = 0.46 * (1 - p * 0.45);
    return out;
  }

  out.foundationScaleXZ = 1;
  out.foundationScaleY = 1;
  out.vatsScale = 1;
  out.drumScaleXZ = 1;
  out.drumScaleY = 1;
  out.domeScaleXZ = 1;
  out.domeScaleY = 1;
  out.domeOffsetY = 0;
  out.portalScale = 1;
  out.constructRingOpacity = 0;
  out.groundRingOpacity = 0;

  const isSpawning = input.guardCount < input.maxGuards;
  const spawnBoost = isSpawning ? 0.5 + clamp01(input.spawnProgress) * 0.5 : 0;

  // Hatch burst flare when an Explosive Larva emerges from the gateway
  let hatchBoost = 0;
  if (input.hatchElapsed >= 0 && input.hatchElapsed < 0.72) {
    const hp = input.hatchElapsed / 0.72;
    hatchBoost = 1 - hp;
    out.hatchFlashScale = 0.65 + easeOutCubic(hp) * 1.9;
    out.hatchFlashOpacity = (1 - hp) * (1 - hp) * 0.88;
  } else {
    out.hatchFlashScale = 1;
    out.hatchFlashOpacity = 0;
  }

  const breathRate = 1.9 + spawnBoost * 1.6;
  const breath = Math.sin(t * breathRate + seed);
  out.domeBreathXZ = 1 + breath * (0.025 + spawnBoost * 0.018);
  out.domeBreathY = 1 - breath * (0.02 + spawnBoost * 0.015);
  out.domeHeaveY = Math.max(0, breath) * (0.75 + spawnBoost * 0.6);

  for (let i = 0; i < 6; i++) {
    const wave = Math.sin(t * (2.6 + spawnBoost * 2.1) + seed + i * 1.05);
    out.sacPulse[i] = 1 + wave * (0.08 + spawnBoost * 0.06) + hatchBoost * 0.14;
  }

  out.amberGlowIntensity =
    0.92 +
    Math.sin(t * (2.4 + spawnBoost * 2.0) + seed) * 0.22 +
    spawnBoost * 0.38 +
    hatchBoost * 0.95;

  out.browPitchZ = Math.sin(t * 2.0 + seed) * 0.045 - hatchBoost * 0.16;
  out.mandibleSpread =
    0.04 + (0.5 + 0.5 * Math.sin(t * 1.8 + seed)) * 0.08 + hatchBoost * 0.34;

  const steamCycle = ((t * (0.4 + spawnBoost * 0.2) + seed * 0.21) % 1 + 1) % 1;
  out.chimneySteamRiseY = steamCycle * 13.5;
  out.chimneySteamScale = 0.5 + steamCycle * 1.1;
  out.chimneySteamOpacity = Math.sin(steamCycle * Math.PI) * (0.3 + spawnBoost * 0.16);

  if (input.hasSlowUpgrade) {
    const auraCycle = ((t * 0.42 + seed * 0.15) % 1 + 1) % 1;
    out.slowAuraScale = 0.92 + Math.sin(t * 2.2 + seed) * 0.06 + auraCycle * 0.06;
    out.slowAuraOpacity = 0.26 + Math.sin(t * 2.6 + seed) * 0.08;
  } else {
    out.slowAuraScale = 1;
    out.slowAuraOpacity = 0;
  }

  if (input.isUpgrading) {
    out.upgradeRingY = 5.0 + (0.5 + 0.5 * Math.sin(t * 2.5)) * 22.0;
    out.upgradeRingOpacity = 0.55 + Math.sin(t * 4.2) * 0.2;
  } else {
    out.upgradeRingY = 5.0;
    out.upgradeRingOpacity = 0;
  }

  return out;
}

// ============================================================================
// 2. EXPLOSIVE LARVA / CHANCRE ("LARVE EXPLOSIVE", temp_guard) ANIMATION POSE
// ============================================================================

export interface ExplosiveLarvaAnimInput {
  elapsedTime: number;
  seedOffset: number;
  isMoving: boolean;
  isAttacking: boolean;
  attackElapsed: number; // seconds since last attack strike, or < 0
  legPhase: number;
}

export interface ExplosiveLarvaAnimPose {
  // Chassis & eager scuttling posture
  bodyOffsetX: number;
  bodyOffsetY: number;
  bodyPitchZ: number;
  bodyRollX: number;

  // Massive bulging golden acid-sac swelling & jiggle
  sacScaleX: number;
  sacScaleY: number;
  sacScaleZ: number;
  sacWobbleX: number;
  sacWobbleZ: number;
  sacGlowIntensity: number;

  // Head & mandible lunge
  headPitchZ: number;
  mandibleSpread: number;

  // Volatile golden acid-blister burst on attack!
  burstScale: number;
  burstOpacity: number;
  burstRingScale: number;
  burstRingOpacity: number;
}

export function createExplosiveLarvaAnimPose(): ExplosiveLarvaAnimPose {
  return {
    bodyOffsetX: 0,
    bodyOffsetY: 0,
    bodyPitchZ: 0,
    bodyRollX: 0,
    sacScaleX: 1,
    sacScaleY: 1,
    sacScaleZ: 1,
    sacWobbleX: 0,
    sacWobbleZ: 0,
    sacGlowIntensity: 0.9,
    headPitchZ: 0,
    mandibleSpread: 0,
    burstScale: 0.5,
    burstOpacity: 0,
    burstRingScale: 1,
    burstRingOpacity: 0,
  };
}

export function evaluateExplosiveLarvaPose(
  input: ExplosiveLarvaAnimInput,
  out: ExplosiveLarvaAnimPose
): ExplosiveLarvaAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;

  // Volatile golden acid-blister burst strike (0.48s duration)
  const attackDur = 0.48;
  const inAttackWindow = input.attackElapsed >= 0 && input.attackElapsed < attackDur;

  if (inAttackWindow) {
    const p = input.attackElapsed / attackDur;
    if (p < 0.34) {
      // Wind-up swell: sac inflates rapidly & leans back before erupting forward
      const w = easeOutCubic(p / 0.34);
      out.bodyOffsetX = -w * 2.2;
      out.bodyOffsetY = w * 1.4;
      out.bodyPitchZ = w * 0.16;
      out.bodyRollX = Math.sin(t * 28) * 0.06;
      out.sacScaleX = 1 + w * 0.24;
      out.sacScaleY = 1 + w * 0.28;
      out.sacScaleZ = 1 + w * 0.32;
      out.sacWobbleX = Math.sin(t * 36) * 0.08;
      out.sacWobbleZ = -w * 0.1;
      out.sacGlowIntensity = 1.2 + w * 1.45;
      out.headPitchZ = -w * 0.15;
      out.mandibleSpread = 0.12 + w * 0.42;
      out.burstScale = 0.3;
      out.burstOpacity = 0;
      out.burstRingScale = 0.6;
      out.burstRingOpacity = 0;
    } else {
      // Eruptive forward slam & volatile golden acid splash burst!
      const s = (p - 0.34) / 0.66;
      const slam = Math.sin(Math.min(1, s * 2.2) * Math.PI);
      const decay = 1 - s;
      out.bodyOffsetX = slam * 4.8;
      out.bodyOffsetY = slam * 1.8;
      out.bodyPitchZ = -slam * 0.2;
      out.bodyRollX = 0;
      out.sacScaleX = 1.18 - s * 0.22 + slam * 0.12;
      out.sacScaleY = 0.92 + decay * 0.22;
      out.sacScaleZ = 1.22 - s * 0.24;
      out.sacWobbleX = 0;
      out.sacWobbleZ = slam * 0.18;
      out.sacGlowIntensity = 1.0 + decay * 1.75;
      out.headPitchZ = slam * 0.22;
      out.mandibleSpread = 0.08 + decay * 0.35;

      out.burstScale = 0.55 + easeOutCubic(s) * 1.95;
      out.burstOpacity = decay * decay * 0.82;
      out.burstRingScale = 0.75 + easeOutCubic(s) * 2.2;
      out.burstRingOpacity = decay * 0.76;
    }
    return out;
  }

  out.burstScale = 0.5;
  out.burstOpacity = 0;
  out.burstRingScale = 1;
  out.burstRingOpacity = 0;

  if (input.isMoving) {
    // Fast, wobbly, heavy-bellied Baneling/Larva scuttle!
    const step = input.legPhase;
    const bounce = Math.abs(Math.sin(step));
    const sway = Math.sin(step * 0.5);
    out.bodyOffsetX = 0;
    out.bodyOffsetY = bounce * 1.35;
    out.bodyPitchZ = -0.08 + bounce * 0.06;
    out.bodyRollX = sway * 0.14;

    const jiggle = Math.sin(step - 0.8);
    out.sacScaleX = 1.02 - jiggle * 0.055;
    out.sacScaleY = 0.98 + jiggle * 0.075;
    out.sacScaleZ = 1.03 + Math.cos(step) * 0.065;
    out.sacWobbleX = -sway * 0.16;
    out.sacWobbleZ = jiggle * 0.08;
    out.sacGlowIntensity = 1.05 + Math.sin(t * 6.0 + seed) * 0.26;
    out.headPitchZ = 0.05 + Math.sin(step) * 0.05;
    out.mandibleSpread = 0.12 + (0.5 + 0.5 * Math.sin(step * 0.8)) * 0.14;
    return out;
  }

  // Idle volatile pulsing & restless breathing
  const pulse = Math.sin(t * 3.4 + seed);
  const subPulse = Math.sin(t * 6.8 + seed * 1.7);
  out.bodyOffsetX = 0;
  out.bodyOffsetY = Math.max(0, pulse) * 0.45;
  out.bodyPitchZ = pulse * 0.035;
  out.bodyRollX = Math.sin(t * 1.9 + seed) * 0.04;
  out.sacScaleX = 1 + pulse * 0.065;
  out.sacScaleY = 1 - pulse * 0.04 + subPulse * 0.025;
  out.sacScaleZ = 1 + pulse * 0.085;
  out.sacWobbleX = Math.sin(t * 2.1 + seed) * 0.04;
  out.sacWobbleZ = pulse * 0.03;
  out.sacGlowIntensity = 0.88 + (0.5 + 0.5 * pulse) * 0.36;
  out.headPitchZ = Math.sin(t * 2.3 + seed) * 0.06;
  out.mandibleSpread = 0.05 + (0.5 + 0.5 * Math.sin(t * 2.9 + seed)) * 0.11;

  return out;
}
