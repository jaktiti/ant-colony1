/**
 * Pure zero-allocation 3D procedural kinematics evaluators for the 3 core combat ant castes:
 *  1. Soldier ("Soldat") — alternating rapid claw-arm slash & mandible chomp lunge
 *  2. Titan ("Titan - Apex Colossus") — heavy overhead double-arm ground slam & stag-horn gore with shockwave
 *  3. Spitter ("Cracheur" Form 1 & "Artilleur Lourd" Form 2):
 *       * Form 1 (Base): physical backward kickback recoil when firing + acid-sac compression
 *       * Form 2 (Heavy Artillery): grounded siege brace + heavy dorsal mortar barrel recoil + bladder surge
 *       * 4 distinct deterministic idle animations cycling organically per unit
 *       * Mutation Egg Cocoon metamorphosis (base -> pulsing egg -> hatch burst -> Form 2)
 */

// ============================================================================
// 1. SOLDIER ("SOLDAT") KINEMATICS
// ============================================================================

export const SOLDIER_STRIKE_DURATION = 0.44;

export interface SoldierAnimInput {
  elapsedTime: number;
  seedOffset: number;
  walkPhase: number;
  moveWeight: number;
  /** Normalized strike progress [0..1], or < 0 when not striking */
  strikeProgress: number;
  /** 0 = left claw rend, 1 = right claw rend, 2 = twin cross-slash & bite */
  strikeVariant: number;
}

export interface SoldierAnimPose {
  bodyLiftY: number;
  bodyLungeX: number;
  torsoPitchZ: number;
  torsoYawY: number;
  headPitchZ: number;
  headYawY: number;
  mandibleOpen: number;
  leftArmSwingZ: number;
  leftArmSweepY: number;
  leftForearmCurl: number;
  rightArmSwingZ: number;
  rightArmSweepY: number;
  rightForearmCurl: number;
  gasterPitchZ: number;
  legStrideL: number;
  legStrideR: number;
  slashOpacity: number;
  slashScale: number;
  slashRollX: number;
}

export function createSoldierAnimPose(): SoldierAnimPose {
  return {
    bodyLiftY: 0,
    bodyLungeX: 0,
    torsoPitchZ: 0,
    torsoYawY: 0,
    headPitchZ: 0,
    headYawY: 0,
    mandibleOpen: 0,
    leftArmSwingZ: 0,
    leftArmSweepY: 0,
    leftForearmCurl: 0,
    rightArmSwingZ: 0,
    rightArmSweepY: 0,
    rightForearmCurl: 0,
    gasterPitchZ: 0,
    legStrideL: 0,
    legStrideR: 0,
    slashOpacity: 0,
    slashScale: 1,
    slashRollX: 0,
  };
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smoothstep(u: number): number {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
}

export function evaluateSoldierPose(
  input: SoldierAnimInput,
  out: SoldierAnimPose
): SoldierAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const move = clamp01(input.moveWeight);
  const idle = 1 - move;

  // Alert martial breathing + nimble armored stride
  const breath = Math.sin(t * 2.4 + seed);
  const walkSin = Math.sin(input.walkPhase);
  const walkCos = Math.cos(input.walkPhase);

  out.bodyLiftY = Math.abs(walkSin) * 1.1 * move + breath * 0.35 * idle;
  out.bodyLungeX = 0;
  out.torsoPitchZ = -0.05 * move + breath * 0.04 * idle;
  out.torsoYawY = walkCos * 0.08 * move;
  out.headPitchZ = breath * 0.05 * idle;
  out.headYawY = Math.sin(t * 1.1 + seed * 1.7) * 0.14 * idle;
  out.mandibleOpen = 0.06 + (0.5 + 0.5 * Math.sin(t * 3.1 + seed)) * 0.06 * idle;

  out.leftArmSwingZ = walkSin * 0.25 * move + breath * 0.06 * idle;
  out.leftArmSweepY = 0.12;
  out.leftForearmCurl = 0.18 + breath * 0.05;
  out.rightArmSwingZ = -walkSin * 0.25 * move + breath * 0.06 * idle;
  out.rightArmSweepY = -0.12;
  out.rightForearmCurl = 0.18 + breath * 0.05;

  out.gasterPitchZ = -0.14 + breath * 0.04 - move * 0.05;
  out.legStrideL = walkSin * 0.48 * move;
  out.legStrideR = -walkSin * 0.48 * move;
  out.slashOpacity = 0;
  out.slashScale = 1;
  out.slashRollX = 0;

  // Fierce 3-beat Soldier Claw-Slash & Mandible Lunge
  if (input.strikeProgress >= 0 && input.strikeProgress <= 1) {
    const p = input.strikeProgress;
    const v = ((input.strikeVariant % 3) + 3) % 3;

    // 0..0.28 coiled windup, 0.28..0.62 snapping lunge & claw slash, 0.62..1.0 recover
    let windup = 0;
    let strike = 0;
    if (p < 0.28) {
      windup = smoothstep(p / 0.28);
    } else if (p < 0.62) {
      const u = (p - 0.28) / 0.34;
      windup = 1 - smoothstep(u * 2.2);
      strike = Math.sin(u * Math.PI);
    } else {
      const u = (p - 0.62) / 0.38;
      strike = (1 - smoothstep(u)) * 0.15;
    }

    out.bodyLungeX = -2.2 * windup + 6.4 * strike;
    out.bodyLiftY += 1.6 * windup + 1.2 * strike;
    out.torsoPitchZ += 0.22 * windup - 0.34 * strike;
    out.headPitchZ += -0.18 * windup + 0.24 * strike;
    out.mandibleOpen = 0.55 * windup + 0.08 * (1 - strike) + 0.35 * Math.max(0, 1 - Math.abs(p - 0.38) * 6);

    if (v === 0) {
      // Left-claw horizontal rending slash
      out.torsoYawY = -0.34 * windup + 0.46 * strike;
      out.leftArmSwingZ = 0.95 * windup - 1.15 * strike;
      out.leftArmSweepY = 0.68 * windup - 0.85 * strike;
      out.leftForearmCurl = -0.35 * strike;
      out.rightArmSwingZ = -0.3 * windup;
      out.slashRollX = 0.32;
    } else if (v === 1) {
      // Right-claw reverse rending slash
      out.torsoYawY = 0.34 * windup - 0.46 * strike;
      out.rightArmSwingZ = 0.95 * windup - 1.15 * strike;
      out.rightArmSweepY = -0.68 * windup + 0.85 * strike;
      out.rightForearmCurl = -0.35 * strike;
      out.leftArmSwingZ = -0.3 * windup;
      out.slashRollX = -0.32;
    } else {
      // Twin X-rending cross-slash + fierce forward mandible bite!
      out.torsoYawY = 0;
      out.leftArmSwingZ = 1.05 * windup - 1.25 * strike;
      out.rightArmSwingZ = 1.05 * windup - 1.25 * strike;
      out.leftArmSweepY = 0.72 * windup - 0.62 * strike;
      out.rightArmSweepY = -0.72 * windup + 0.62 * strike;
      out.leftForearmCurl = -0.45 * strike;
      out.rightForearmCurl = -0.45 * strike;
      out.bodyLungeX += 2.2 * strike;
      out.slashRollX = 0;
    }

    if (p >= 0.28 && p <= 0.64) {
      const sp = (p - 0.28) / 0.36;
      out.slashOpacity = Math.sin(sp * Math.PI) * (v === 2 ? 0.92 : 0.78);
      out.slashScale = 0.78 + sp * (v === 2 ? 0.56 : 0.42);
    }
  }

  return out;
}

// ============================================================================
// 2. TITAN ("TITAN - APEX COLOSSUS") KINEMATICS
// ============================================================================

export const TITAN_SLAM_DURATION = 0.76;

export interface TitanAnimInput {
  elapsedTime: number;
  seedOffset: number;
  walkPhase: number;
  moveWeight: number;
  /** Normalized heavy slam/cleave progress [0..1], or < 0 when not attacking */
  strikeProgress: number;
  /** 0 = colossal overhead double-arm ground slam, 1 = stag-horn gore & sweep cleave */
  strikeVariant: number;
}

export interface TitanAnimPose {
  bodyLiftY: number;
  bodyLungeX: number;
  torsoPitchZ: number;
  torsoYawY: number;
  headPitchZ: number;
  mandibleOpen: number;
  leftArmRaiseZ: number;
  leftArmSpreadY: number;
  rightArmRaiseZ: number;
  rightArmSpreadY: number;
  gasterPitchZ: number;
  legStrideL: number;
  legStrideR: number;
  shockwaveOpacity: number;
  shockwaveScale: number;
  ventGlowIntensity: number;
}

export function createTitanAnimPose(): TitanAnimPose {
  return {
    bodyLiftY: 0,
    bodyLungeX: 0,
    torsoPitchZ: 0,
    torsoYawY: 0,
    headPitchZ: 0,
    mandibleOpen: 0,
    leftArmRaiseZ: 0,
    leftArmSpreadY: 0,
    rightArmRaiseZ: 0,
    rightArmSpreadY: 0,
    gasterPitchZ: 0,
    legStrideL: 0,
    legStrideR: 0,
    shockwaveOpacity: 0,
    shockwaveScale: 0.4,
    ventGlowIntensity: 1.0,
  };
}

export function evaluateTitanPose(
  input: TitanAnimInput,
  out: TitanAnimPose
): TitanAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const move = clamp01(input.moveWeight);
  const idle = 1 - move;

  // Heavy seismic lumbering gait + deep dreadnought breathing
  const breath = Math.sin(t * 1.45 + seed);
  const walkSin = Math.sin(input.walkPhase * 0.72);
  const walkCos = Math.cos(input.walkPhase * 0.72);

  out.bodyLiftY = Math.abs(walkSin) * 1.4 * move + breath * 0.55 * idle;
  out.bodyLungeX = 0;
  out.torsoPitchZ = -0.06 * move + breath * 0.045 * idle;
  out.torsoYawY = walkCos * 0.1 * move;
  out.headPitchZ = breath * 0.05 * idle;
  out.mandibleOpen = 0.08 + (0.5 + 0.5 * breath) * 0.07 * idle;

  out.leftArmRaiseZ = walkSin * 0.22 * move + breath * 0.08 * idle;
  out.leftArmSpreadY = 0.16;
  out.rightArmRaiseZ = -walkSin * 0.22 * move + breath * 0.08 * idle;
  out.rightArmSpreadY = -0.16;

  out.gasterPitchZ = -0.16 + breath * 0.04;
  out.legStrideL = walkSin * 0.36 * move;
  out.legStrideR = -walkSin * 0.36 * move;
  out.shockwaveOpacity = 0;
  out.shockwaveScale = 0.4;
  out.ventGlowIntensity = 0.85 + (0.5 + 0.5 * breath) * 0.28;

  // Colossal Titan Ground-Slam / Horn-Gore Cleave (dramatic slow rear-up -> crushing slam -> seismic ring!)
  if (input.strikeProgress >= 0 && input.strikeProgress <= 1) {
    const p = input.strikeProgress;
    const isHornGore = (input.strikeVariant & 1) === 1;

    if (!isHornGore) {
      // Variant 0: Colossal Overhead Double-Arm Ground Slam!
      if (p < 0.42) {
        // Towering rear-up windup
        const u = smoothstep(p / 0.42);
        out.bodyLiftY += 5.4 * u;
        out.bodyLungeX = -3.8 * u;
        out.torsoPitchZ = 0.46 * u; // rears back powerfully
        out.headPitchZ = 0.25 * u;
        out.leftArmRaiseZ = 1.42 * u;
        out.rightArmRaiseZ = 1.42 * u;
        out.leftArmSpreadY = 0.42 * u;
        out.rightArmSpreadY = -0.42 * u;
        out.mandibleOpen = 0.52 * u;
        out.ventGlowIntensity = 1.0 + u * 0.85;
      } else if (p < 0.64) {
        // Crushing downward slam into the earth!
        const u = smoothstep((p - 0.42) / 0.22);
        out.bodyLiftY += 5.4 * (1 - u) - 2.2 * u;
        out.bodyLungeX = -3.8 * (1 - u) + 8.6 * u;
        out.torsoPitchZ = 0.46 * (1 - u) - 0.48 * u;
        out.headPitchZ = 0.25 * (1 - u) - 0.35 * u;
        out.leftArmRaiseZ = 1.42 * (1 - u) - 0.92 * u;
        out.rightArmRaiseZ = 1.42 * (1 - u) - 0.92 * u;
        out.leftArmSpreadY = 0.42 * (1 - u) - 0.22 * u;
        out.rightArmSpreadY = -0.42 * (1 - u) + 0.22 * u;
        out.mandibleOpen = 0.52 * (1 - u * 0.7);
        out.ventGlowIntensity = 1.85;
      } else {
        // Heavy recovery as ground shockwave ripples outward
        const u = smoothstep((p - 0.64) / 0.36);
        out.bodyLiftY += -2.2 * (1 - u);
        out.bodyLungeX = 8.6 * (1 - u);
        out.torsoPitchZ = -0.48 * (1 - u);
        out.headPitchZ = -0.35 * (1 - u);
        out.leftArmRaiseZ = -0.92 * (1 - u);
        out.rightArmRaiseZ = -0.92 * (1 - u);
        out.ventGlowIntensity = 1.0 + 0.85 * (1 - u);
      }

      // Ground shockwave burst right from impact (p = 0.54..0.98)
      if (p >= 0.54 && p <= 0.98) {
        const su = (p - 0.54) / 0.44;
        out.shockwaveOpacity = Math.pow(1 - su, 1.3) * 0.88;
        out.shockwaveScale = 0.55 + su * 1.45;
      }
    } else {
      // Variant 1: Stag-Horn Gore Charge & Wide Sweeping Cleave
      if (p < 0.36) {
        const u = smoothstep(p / 0.36);
        out.bodyLiftY += -1.5 * u;
        out.bodyLungeX = -4.2 * u;
        out.torsoPitchZ = -0.28 * u; // lowers giant stag horns forward
        out.torsoYawY = -0.42 * u;
        out.headPitchZ = -0.42 * u;
        out.leftArmRaiseZ = 0.85 * u;
        out.rightArmRaiseZ = -0.35 * u;
        out.mandibleOpen = 0.6 * u;
        out.ventGlowIntensity = 1.0 + u * 0.75;
      } else if (p < 0.66) {
        const u = smoothstep((p - 0.36) / 0.3);
        out.bodyLiftY += 3.2 * Math.sin(u * Math.PI);
        out.bodyLungeX = -4.2 * (1 - u) + 9.4 * u;
        out.torsoPitchZ = -0.28 * (1 - u) + 0.38 * u; // violent upward horn gore!
        out.torsoYawY = -0.42 * (1 - u) + 0.58 * u;
        out.headPitchZ = -0.42 * (1 - u) + 0.46 * u;
        out.leftArmRaiseZ = 0.85 * (1 - u) - 0.85 * u;
        out.rightArmRaiseZ = -0.35 * (1 - u) + 0.75 * u;
        out.ventGlowIntensity = 1.75;
      } else {
        const u = smoothstep((p - 0.66) / 0.34);
        out.bodyLungeX = 9.4 * (1 - u);
        out.torsoPitchZ = 0.38 * (1 - u);
        out.torsoYawY = 0.58 * (1 - u);
        out.headPitchZ = 0.46 * (1 - u);
        out.ventGlowIntensity = 1.0 + 0.75 * (1 - u);
      }

      if (p >= 0.48 && p <= 0.9) {
        const su = (p - 0.48) / 0.42;
        out.shockwaveOpacity = Math.pow(1 - su, 1.4) * 0.62;
        out.shockwaveScale = 0.5 + su * 1.15;
      }
    }
  }

  return out;
}

// ============================================================================
// 3. SPITTER ("CRACHEUR" FORM 1 & "ARTILLEUR LOURD" FORM 2) + EGG COCOON
// ============================================================================

export const SPITTER_BASE_RECOIL_DURATION = 0.56;
export const SPITTER_HEAVY_RECOIL_DURATION = 0.78;
export const SPITTER_HATCH_FLASH_DURATION = 0.95;

/** 4 distinct idle animation variants ("animations d'attente, 4 à peu près") */
export type SpitterIdleVariant = 0 | 1 | 2 | 3;

export const SPITTER_IDLE_CYCLE_SECONDS = 3.8;

export interface SpitterAnimInput {
  elapsedTime: number;
  seedOffset: number;
  form: 'base' | 'heavy';
  walkPhase: number;
  moveWeight: number;
  /** Normalized firing recoil progress [0..1], or < 0 when not firing */
  fireProgress: number;
  /** True while mutating into Heavy Artillery Spitter inside the Egg Cocoon */
  isMorphing: boolean;
  /** Normalized morph progress [0..1] */
  morphProgress: number;
  /** Seconds since completing Heavy Spitter morph (-1 if none recently) */
  morphHatchElapsed: number;
}

export interface SpitterAnimPose {
  // Visibility & form switch
  showBaseChassis: boolean;
  showHeavyCannon: boolean;
  unitScale: number;

  // Body recoil & posture
  recoilOffsetX: number; // Negative = visible physical backward kickback!
  bodyLiftY: number;
  bodyPitchZ: number;
  bodyRollX: number;

  // Head, jaw, antennae, drool
  headPitchZ: number;
  headYawY: number;
  mandibleOpen: number;
  antennaWaveL: number;
  antennaWaveR: number;
  droolStretchY: number;

  // Base gaster / acid sacs & Heavy dorsal mortar cannon
  gasterScaleXZ: number;
  gasterScaleY: number;
  gasterPitchZ: number;
  cannonRecoilX: number;
  cannonPitchZ: number;
  cannonYawY: number;
  bladderPulse: number;
  acidGlowIntensity: number;

  // Muzzle spit / mortar flash
  muzzleFlashOpacity: number;
  muzzleFlashScale: number;

  // Legs
  legStrideL: number;
  legStrideR: number;
  legBraceDrop: number;

  // Active deterministic idle variant (0..3)
  idleVariant: SpitterIdleVariant;

  // Egg Cocoon Mutation ("animation d'amélioration comme un œuf")
  cocoonVisible: boolean;
  cocoonScaleXZ: number;
  cocoonScaleY: number;
  cocoonWobbleX: number;
  cocoonWobbleZ: number;
  cocoonGlowIntensity: number;
  cocoonRingOpacity: number;
  cocoonRingScale: number;
  hatchFlashOpacity: number;
  hatchFlashScale: number;
}

export function createSpitterAnimPose(): SpitterAnimPose {
  return {
    showBaseChassis: true,
    showHeavyCannon: false,
    unitScale: 1,

    recoilOffsetX: 0,
    bodyLiftY: 0,
    bodyPitchZ: 0,
    bodyRollX: 0,

    headPitchZ: 0,
    headYawY: 0,
    mandibleOpen: 0,
    antennaWaveL: 0,
    antennaWaveR: 0,
    droolStretchY: 1,

    gasterScaleXZ: 1,
    gasterScaleY: 1,
    gasterPitchZ: 0,
    cannonRecoilX: 0,
    cannonPitchZ: 0,
    cannonYawY: 0,
    bladderPulse: 1,
    acidGlowIntensity: 0.9,

    muzzleFlashOpacity: 0,
    muzzleFlashScale: 0.5,

    legStrideL: 0,
    legStrideR: 0,
    legBraceDrop: 0,

    idleVariant: 0,

    cocoonVisible: false,
    cocoonScaleXZ: 0.01,
    cocoonScaleY: 0.01,
    cocoonWobbleX: 0,
    cocoonWobbleZ: 0,
    cocoonGlowIntensity: 0,
    cocoonRingOpacity: 0,
    cocoonRingScale: 1,
    hatchFlashOpacity: 0,
    hatchFlashScale: 1,
  };
}

export function selectSpitterIdleVariant(
  elapsedTime: number,
  seedOffset: number
): { variant: SpitterIdleVariant; phase: number } {
  const rawCycle = Math.max(0, elapsedTime + seedOffset * 1.9) / SPITTER_IDLE_CYCLE_SECONDS;
  const cycleIndex = Math.floor(rawCycle);
  const phase = rawCycle - cycleIndex;
  // Deterministic non-repeating pseudo-order across 4 distinct idle animations
  const variant = ((cycleIndex + Math.floor(Math.abs(seedOffset) * 3)) % 4) as SpitterIdleVariant;
  return { variant, phase };
}

export function evaluateSpitterPose(
  input: SpitterAnimInput,
  out: SpitterAnimPose
): SpitterAnimPose {
  const t = input.elapsedTime;
  const seed = input.seedOffset;
  const isHeavy = input.form === 'heavy';
  const move = clamp01(input.moveWeight);
  const idle = 1 - move;

  // Reset VFX defaults
  out.muzzleFlashOpacity = 0;
  out.muzzleFlashScale = 0.5;
  out.hatchFlashOpacity = 0;
  out.hatchFlashScale = 1;
  out.cocoonVisible = false;
  out.cocoonScaleXZ = 0.01;
  out.cocoonScaleY = 0.01;
  out.cocoonWobbleX = 0;
  out.cocoonWobbleZ = 0;
  out.cocoonGlowIntensity = 0;
  out.cocoonRingOpacity = 0;
  out.cocoonRingScale = 1;

  // 1. Egg Cocoon Morphing Override ("animation d'amélioration comme un œuf")
  if (input.isMorphing) {
    const mp = clamp01(input.morphProgress);
    // Shrink base unit inside cocoon quickly in the first 15%, stay encased until completion
    const tuck = 1 - smoothstep(mp / 0.16);
    out.showBaseChassis = tuck > 0.02;
    out.showHeavyCannon = false;
    out.unitScale = Math.max(0.01, tuck);

    out.cocoonVisible = true;
    const growth = 0.62 + 0.54 * Math.pow(mp, 0.72);
    const throbFreq = 4.2 + mp * 8.5;
    const throb = Math.sin(t * throbFreq + seed);
    const throbAmp = 0.06 + mp * 0.075;

    out.cocoonScaleXZ = growth * (1 + throb * throbAmp);
    out.cocoonScaleY = growth * (1 - throb * throbAmp * 0.6);

    const wobbleAmp = 0.04 + mp * mp * 0.19;
    out.cocoonWobbleZ = Math.sin(t * (3.8 + mp * 9.0) + seed) * wobbleAmp;
    out.cocoonWobbleX = Math.cos(t * (3.1 + mp * 6.5) + seed) * wobbleAmp * 0.7;

    out.cocoonGlowIntensity = 0.45 + mp * 0.65 + (0.5 + 0.5 * throb) * 0.25;
    out.cocoonRingOpacity = 0.42 + mp * 0.42 + (0.5 + 0.5 * throb) * 0.16;
    out.cocoonRingScale = 0.88 + mp * 0.34 + throb * 0.06;

    out.recoilOffsetX = 0;
    out.bodyLiftY = 0;
    out.bodyPitchZ = 0;
    out.bodyRollX = 0;
    out.headPitchZ = 0;
    out.headYawY = 0;
    out.mandibleOpen = 0;
    out.antennaWaveL = 0;
    out.antennaWaveR = 0;
    out.droolStretchY = 1;
    out.gasterScaleXZ = 1;
    out.gasterScaleY = 1;
    out.gasterPitchZ = 0;
    out.cannonRecoilX = 0;
    out.cannonPitchZ = 0;
    out.cannonYawY = 0;
    out.bladderPulse = 1;
    out.acidGlowIntensity = 0.9;
    out.legStrideL = 0;
    out.legStrideR = 0;
    out.legBraceDrop = 0;
    out.idleVariant = 0;
    return out;
  }

  // Normal active unit (Form 1 Base OR Form 2 Heavy Artillery)
  out.showBaseChassis = true;
  out.showHeavyCannon = isHeavy;
  out.unitScale = 1;

  // Hatch burst right after Heavy Artillery Spitter breaks out of the Mutation Egg!
  const hasHatch =
    input.morphHatchElapsed >= 0 && input.morphHatchElapsed < SPITTER_HATCH_FLASH_DURATION;
  const hatchNorm = hasHatch ? input.morphHatchElapsed / SPITTER_HATCH_FLASH_DURATION : 1;
  const hatchImpulse = hasHatch ? Math.pow(1 - hatchNorm, 1.5) : 0;
  if (hasHatch) {
    out.hatchFlashOpacity = Math.sin(hatchNorm * Math.PI) * 0.88;
    out.hatchFlashScale = 0.8 + hatchNorm * 1.45;
    out.unitScale = 1 + hatchImpulse * 0.16;
  }

  const walkSin = Math.sin(input.walkPhase * (isHeavy ? 0.8 : 1.0));
  const walkCos = Math.cos(input.walkPhase * (isHeavy ? 0.8 : 1.0));
  const baseBreath = Math.sin(t * 2.1 + seed);

  // Baseline walk + breathing
  out.recoilOffsetX = 0;
  out.bodyLiftY = Math.abs(walkSin) * (isHeavy ? 0.85 : 1.05) * move + baseBreath * 0.25 * idle;
  out.bodyPitchZ = -0.04 * move + baseBreath * 0.02 * idle;
  out.bodyRollX = walkCos * 0.06 * move;
  out.headPitchZ = baseBreath * 0.03 * idle;
  out.headYawY = 0;
  out.mandibleOpen = 0.08 + (0.5 + 0.5 * baseBreath) * 0.05;
  out.antennaWaveL = Math.sin(t * 3.4 + seed) * 0.14;
  out.antennaWaveR = Math.cos(t * 3.1 + seed + 0.5) * 0.14;
  out.droolStretchY = 0.86 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.6 + seed));

  out.gasterScaleXZ = 1 + baseBreath * 0.045;
  out.gasterScaleY = 1 + baseBreath * 0.038;
  out.gasterPitchZ = -0.08 + baseBreath * 0.03;
  out.cannonRecoilX = 0;
  out.cannonPitchZ = 0.06 + baseBreath * 0.025 * idle;
  out.cannonYawY = 0;
  out.bladderPulse = 1 + baseBreath * 0.075;
  out.acidGlowIntensity = 0.78 + (0.5 + 0.5 * baseBreath) * 0.22 + hatchImpulse * 0.75;

  out.legStrideL = walkSin * (isHeavy ? 0.36 : 0.48) * move;
  out.legStrideR = -walkSin * (isHeavy ? 0.36 : 0.48) * move;
  out.legBraceDrop = 0;

  // 2. 4 Distinct Idle Animations ("animations d'attente, 4 à peu près") when not firing & calm
  const { variant, phase } = selectSpitterIdleVariant(t, seed);
  out.idleVariant = variant;

  const isFiring = input.fireProgress >= 0 && input.fireProgress <= 1;
  if (!isFiring && idle > 0.15) {
    // Smooth bell envelope so transitions between the 4 idle animations never pop
    const env = Math.sin(phase * Math.PI) * idle;

    if (variant === 0) {
      // Idle #1: Deep acid-sac pressure throb & viscous drool drip
      const pulse = Math.sin(phase * Math.PI * 4);
      out.gasterScaleXZ += (0.09 + 0.05 * pulse) * env;
      out.gasterScaleY += (0.07 + 0.04 * pulse) * env;
      out.bladderPulse += (0.14 + 0.06 * pulse) * env;
      out.droolStretchY = 0.8 + 0.58 * (0.5 + 0.5 * Math.sin(phase * Math.PI * 2)) * env;
      out.acidGlowIntensity += 0.26 * env;
      out.bodyLiftY += 0.35 * pulse * env;
    } else if (variant === 1) {
      // Idle #2: Alert sentinel scan — head & dorsal mortar sweep left then right, antennae probing
      const scan = Math.sin(phase * Math.PI * 2);
      out.headYawY = scan * 0.42 * env;
      out.headPitchZ += 0.12 * env;
      out.cannonYawY = scan * 0.26 * env;
      out.cannonPitchZ += 0.14 * Math.abs(scan) * env;
      out.antennaWaveL += scan * 0.34 * env;
      out.antennaWaveR -= scan * 0.34 * env;
    } else if (variant === 2) {
      // Idle #3: Venom prime / acid cough-gulp (thorax heaves, mandibles click wide, cannon primes)
      const gulp = Math.pow(Math.sin(phase * Math.PI), 1.6);
      const click = Math.abs(Math.sin(phase * Math.PI * 3));
      out.bodyPitchZ += 0.14 * gulp * env;
      out.headPitchZ += 0.26 * gulp * env;
      out.mandibleOpen += (0.28 + 0.22 * click) * env;
      out.gasterScaleXZ -= 0.06 * gulp * env;
      out.cannonPitchZ += 0.18 * gulp * env;
      out.bladderPulse += 0.18 * gulp * env;
      out.droolStretchY += 0.35 * gulp * env;
    } else {
      // Idle #4: Carapace shudder & restless leg weight-shift
      const shift = Math.sin(phase * Math.PI * 2);
      const shudder = Math.sin(phase * Math.PI * 10) * Math.sin(phase * Math.PI);
      out.bodyRollX += (shift * 0.11 + shudder * 0.06) * env;
      out.legStrideL += shift * 0.24 * env;
      out.legStrideR -= shift * 0.24 * env;
      out.gasterPitchZ += shudder * 0.1 * env;
      out.antennaWaveL += shudder * 0.25 * env;
      out.antennaWaveR += shudder * 0.25 * env;
    }
  }

  // 3. Distinct Firing Animations:
  //    - Form 1 (Base): Physical backward kickback RECOIL + mouth spit + abdomen squeeze!
  //    - Form 2 (Heavy): Grounded siege brace + dorsal mortar cannon piston kickback + bladder discharge!
  if (isFiring) {
    const p = input.fireProgress;

    if (!isHeavy) {
      // FORM 1 (BASE CRACHEUR): Crisp spit launch with unmistakable backward RECOIL ("recul")!
      // 0..0.18: brief spit launch kick -> 0.18..0.55: sliding back on recoil -> 0.55..1.0: springy settle forward
      if (p < 0.2) {
        const u = smoothstep(p / 0.2);
        // Immediate punchy kickback as acid glob blasts out of the mouth
        out.recoilOffsetX = -8.5 * u;
        out.bodyPitchZ = 0.26 * u; // nose kicks up from spit recoil
        out.bodyLiftY += 1.2 * u;
        out.headPitchZ = 0.32 * u;
        out.mandibleOpen = 0.65 * u;
        out.gasterScaleXZ = 1 - 0.16 * u; // abdomen squeezes acid forward!
        out.gasterScaleY = 1 + 0.14 * u;
        out.acidGlowIntensity = 1.45;
        out.legStrideL = -0.35 * u;
        out.legStrideR = -0.35 * u;
      } else {
        const u = smoothstep((p - 0.2) / 0.8);
        const holdRecoil = Math.pow(1 - u, 1.35);
        // Settles back from backward recoil smoothly
        out.recoilOffsetX = -8.5 * holdRecoil;
        out.bodyPitchZ = 0.26 * holdRecoil - 0.05 * Math.sin(u * Math.PI);
        out.bodyLiftY += 1.2 * holdRecoil;
        out.headPitchZ = 0.32 * holdRecoil;
        out.mandibleOpen = 0.65 * Math.max(0, 1 - u * 1.8);
        out.gasterScaleXZ = 1 - 0.16 * holdRecoil;
        out.gasterScaleY = 1 + 0.14 * holdRecoil;
        out.acidGlowIntensity = 0.85 + 0.6 * holdRecoil;
        out.legStrideL = -0.35 * holdRecoil;
        out.legStrideR = -0.35 * holdRecoil;
      }

      if (p < 0.26) {
        const fu = p / 0.26;
        out.muzzleFlashOpacity = Math.sin(fu * Math.PI) * 0.9;
        out.muzzleFlashScale = 0.65 + fu * 0.85;
      }
    } else {
      // FORM 2 (ARTILLEUR LOURD): Heavy Dorsal Acid Mortar Firing!
      // Legs dig into ground, twin acid pressure bladders discharge, dorsal mortar slams backward in piston recoil!
      if (p < 0.22) {
        const u = smoothstep(p / 0.22);
        out.legBraceDrop = 2.4 * u; // digs chassis into dirt to absorb artillery blast
        out.recoilOffsetX = -4.8 * u; // heavy chassis nudge backward
        out.bodyPitchZ = 0.18 * u;
        out.cannonRecoilX = -8.8 * u; // massive dorsal mortar barrel kickback!
        out.cannonPitchZ = 0.36 * u; // barrel kicks upward on mortar launch
        out.bladderPulse = 1 + 0.32 * Math.sin(u * Math.PI) - 0.14 * u;
        out.acidGlowIntensity = 1.65;
        out.mandibleOpen = 0.38 * u;
      } else {
        const u = smoothstep((p - 0.22) / 0.78);
        const rec = Math.pow(1 - u, 1.45);
        out.legBraceDrop = 2.4 * rec;
        out.recoilOffsetX = -4.8 * rec;
        out.bodyPitchZ = 0.18 * rec;
        out.cannonRecoilX = -8.8 * rec;
        out.cannonPitchZ = 0.06 + 0.3 * rec;
        out.bladderPulse = 1 - 0.14 * rec + 0.08 * Math.sin(u * Math.PI);
        out.acidGlowIntensity = 0.82 + 0.82 * rec;
        out.mandibleOpen = 0.38 * rec;
      }

      if (p < 0.32) {
        const fu = p / 0.32;
        out.muzzleFlashOpacity = Math.sin(fu * Math.PI) * 0.96;
        out.muzzleFlashScale = 1.0 + fu * 1.25;
      }
    }
  }

  return out;
}
