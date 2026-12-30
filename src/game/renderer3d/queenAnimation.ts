/**
 * Pure procedural kinematics for the Classic Queen (Reine Classique) 3D rig.
 * Computes:
 * - Alternating 4-leg diagonal tetrapod walking gait
 * - 3-hit melee claw/mandible combo animation + slash arc flash
 * - Royal bio-weaving construction animation + sculpting halo VFX
 * - 3 distinct idle fidget choreographies:
 *     0: survey_turn      (upper body & crowned head turn far over shoulder, legs planted, then return)
 *     1: wing_stretch     (full-power wing spread & rapid high-frequency stretch buzz)
 *     2: sovereign_ascend (hovering wing-beat levitation + sovereign command pose + golden royal aura)
 *
 * Zero heap allocations per frame when writing into a reusable QueenAnimPose.
 */

export type QueenIdleFidgetType = -1 | 0 | 1 | 2;

export const QUEEN_IDLE_FIDGET_DURATIONS: Record<0 | 1 | 2, number> = {
  0: 3.4, // Upper-body look-back survey
  1: 3.2, // Full-power wing stretch & buzz
  2: 4.3, // Sovereign hovering ascent & royal aura
};

export const QUEEN_MOVE_WING_BEAT_DURATION = 1.35;

/**
 * Natural non-uniform cadence (~40% of move orders) so the Queen flaps her wings
 * occasionally when given movement orders rather than robotically on every click.
 */
export function shouldTriggerMoveOrderWingBeat(moveOrderCount: number): boolean {
  const n = Math.max(1, Math.floor(moveOrderCount));
  const slot = n % 5;
  return slot === 1 || slot === 3;
}

/**
 * Varied natural pause intervals (seconds) between occasional mid-walk wing beats.
 */
export function getNextMoveWingBeatDelay(beatCount: number): number {
  const schedule = [2.8, 4.2, 3.3, 4.9];
  return schedule[((Math.floor(beatCount) % schedule.length) + schedule.length) % schedule.length];
}

export interface QueenLegPose {
  /** Hip yaw sweep: > 0 moves leg forward (+X), < 0 pushes leg backward (-X) */
  forwardSwing: number;
  /** Hip pitch lift: > 0 lifts foot off ground (+Y), < 0 dangles leg downward while hovering */
  stepLift: number;
  /** Knee flexion: >= 0 tucks shin inward */
  kneeBend: number;
}

export interface QueenArmPose {
  /** Shoulder elevation (+Z): > 0 raises arm up, < 0 slashes downward */
  raise: number;
  /** Shoulder horizontal sweep: < 0 opens wide (wind-up/pose), > 0 sweeps inward across center */
  inwardSweep: number;
  /** Elbow flexion (+Z): > 0 cocks forearm back/up, < 0 snaps claws downward/forward */
  elbowBend: number;
}

export interface QueenAnimPose {
  /** Forward lunge along local +X during melee strikes */
  lungeX: number;
  /** Vertical body stride / hover bounce */
  bodyBobY: number;
  /** Upper torso pitch around Z: > 0 rears back, < 0 pitches forward */
  torsoPitch: number;
  /** Upper torso yaw twist around Y during slashes, stride & idle look-back */
  torsoYaw: number;
  /** Upper torso subtle lateral roll around X */
  torsoRoll: number;
  /** Head extra pitch around Z */
  headPitch: number;
  /** Head extra yaw around Y */
  headYaw: number;
  /** Abdomen counter-balance / resin-weaving pitch around Z */
  gasterPitch: number;
  /** Wing flutter yaw spread */
  wingYaw: number;
  /** Wing flutter elevation pitch */
  wingLift: number;
  /** Mandible snap factor [0..1] for jaw bite/weaving expansion */
  mandibleSnap: number;
  /** Melee claw-slash arc flash intensity [0..1] peaking at strike impact */
  slashIntensity: number;
  /** Melee slash tilt: -1 = right-to-left diagonal, +1 = left-to-right diagonal, 0 = twin X-rend */
  slashTilt: number;
  /** Royal bio-weaving construction ring VFX intensity [0..1] */
  buildGlowIntensity: number;
  /** Sovereign hovering ascent golden crown/ring aura VFX intensity [0..1] */
  auraIntensity: number;
  /** Four individual articulated walking legs */
  midLeft: QueenLegPose;
  midRight: QueenLegPose;
  hindLeft: QueenLegPose;
  hindRight: QueenLegPose;
  /** Left & right clawed forearms */
  leftArm: QueenArmPose;
  rightArm: QueenArmPose;
}

export interface QueenAnimInput {
  /** Elapsed simulation time in seconds */
  time: number;
  /** Continuously accumulating walk phase (driven by distance / ant.legPhase) */
  walkPhase: number;
  /** Smoothly damped movement weight in [0..1] (0 = idle, 1 = full stride) */
  moveWeight: number;
  /** Smoothly damped combat-ready stance weight in [0..1] */
  combatWeight: number;
  /** Normalized melee strike progress in [0..1], or -1 when not mid-strike */
  strikeProgress: number;
  /** Melee combo variant: 0 = right cross-slash, 1 = left cross-slash, 2 = twin rend */
  strikeVariant: number;
  /** True when continuously chipping a wall (loops rhythmic melee strikes) */
  isDigging: boolean;
  /** Normalized construction bio-weaving progress in [0..1], or -1 when not constructing */
  buildProgress?: number;
  /** Active idle fidget choreography (-1 = none, 0 = survey turn, 1 = wing stretch, 2 = sovereign ascend) */
  fidgetType?: QueenIdleFidgetType;
  /** Normalized progress of active idle fidget in [0..1] */
  fidgetProgress?: number;
  /** Direction side (-1 left or +1 right) for asymmetric fidgets like survey_turn */
  fidgetSide?: -1 | 1;
  /** Normalized progress in [0..1] of an occasional movement wing-beat burst, or -1 when inactive */
  moveWingBeatProgress?: number;
}

export function createQueenAnimPose(): QueenAnimPose {
  return {
    lungeX: 0,
    bodyBobY: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0,
    headYaw: 0,
    gasterPitch: 0,
    wingYaw: 0,
    wingLift: 0,
    mandibleSnap: 0,
    slashIntensity: 0,
    slashTilt: 0,
    buildGlowIntensity: 0,
    auraIntensity: 0,
    midLeft: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    midRight: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    hindLeft: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    hindRight: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    leftArm: { raise: 0, inwardSweep: 0, elbowBend: 0 },
    rightArm: { raise: 0, inwardSweep: 0, elbowBend: 0 },
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes a single articulated insect walking leg's stride & lift pose.
 * When moveWeight = 0, leg rests cleanly grounded at (0, 0, 0).
 */
function writeLegStride(
  out: QueenLegPose,
  phase: number,
  moveWeight: number,
  strideAmp: number,
  liftAmp: number,
  kneeAmp: number
) {
  if (moveWeight <= 0.001) {
    out.forwardSwing = 0;
    out.stepLift = 0;
    out.kneeBend = 0;
    return;
  }
  const s = Math.sin(phase);
  // Lift occurs while swinging forward (cos(phase) > 0 means d/dt sin(phase) > 0)
  const liftWave = Math.max(0, Math.cos(phase));
  const liftCurve = Math.pow(liftWave, 0.78);
  out.forwardSwing = s * strideAmp * moveWeight;
  out.stepLift = liftCurve * liftAmp * moveWeight;
  out.kneeBend = liftCurve * kneeAmp * moveWeight;
}

/**
 * Evaluates the full hierarchical Classic Queen animation pose into `out`.
 */
export function evaluateClassicQueenPose(input: QueenAnimInput, out: QueenAnimPose): QueenAnimPose {
  const { time, walkPhase, moveWeight, combatWeight, isDigging } = input;
  const mw = Math.max(0, Math.min(1, moveWeight));
  const cw = Math.max(0, Math.min(1, combatWeight));

  // If digging a wall continuously and no discrete strike is active, drive a rhythmic melee loop
  let strikeP = input.strikeProgress;
  let variant = ((Math.floor(input.strikeVariant) % 3) + 3) % 3;
  if (isDigging && strikeP < 0) {
    const cycleRate = 2.1;
    const cycle = time * cycleRate;
    strikeP = cycle - Math.floor(cycle);
    variant = Math.floor(cycle) % 3;
  }

  // 1. WALKING GAIT (Diagonal Tetrapod Insect Gait: midLeft + hindRight vs midRight + hindLeft)
  const phaseA = walkPhase;
  const phaseB = walkPhase + Math.PI;
  writeLegStride(out.midLeft, phaseA, mw, 0.56, 0.44, 0.56);
  writeLegStride(out.hindRight, phaseA + 0.18, mw, 0.50, 0.40, 0.50);
  writeLegStride(out.midRight, phaseB, mw, 0.56, 0.44, 0.56);
  writeLegStride(out.hindLeft, phaseB + 0.18, mw, 0.50, 0.40, 0.50);

  // 2. BASE IDLE + WALK BODY DYNAMICS
  const idleBreath = Math.sin(time * 2.4);
  const strideBounce = Math.abs(Math.sin(walkPhase)) * 1.8 * mw;
  out.bodyBobY = idleBreath * 0.45 * (1 - mw) + strideBounce;
  out.lungeX = 0;

  out.torsoPitch = idleBreath * 0.035 - 0.13 * mw - 0.10 * cw;
  out.torsoYaw = Math.sin(walkPhase) * 0.10 * mw;
  out.torsoRoll = Math.cos(walkPhase) * 0.065 * mw;
  out.headPitch = -idleBreath * 0.03 + 0.06 * mw;
  out.headYaw = Math.sin(time * 1.1) * 0.05 * (1 - mw) * (1 - cw);
  out.gasterPitch = -idleBreath * 0.04 + Math.sin(walkPhase * 2) * 0.05 * mw;

  // Base clawed forearm swing
  const armStride = Math.sin(walkPhase) * 0.28 * mw;
  out.leftArm.raise = idleBreath * 0.04 + armStride + 0.24 * cw;
  out.leftArm.inwardSweep = -0.14 * cw + Math.cos(walkPhase) * 0.12 * mw;
  out.leftArm.elbowBend = 0.18 * cw + Math.max(0, armStride) * 0.35;

  out.rightArm.raise = idleBreath * 0.04 - armStride + 0.24 * cw;
  out.rightArm.inwardSweep = -0.14 * cw - Math.cos(walkPhase) * 0.12 * mw;
  out.rightArm.elbowBend = 0.18 * cw + Math.max(0, -armStride) * 0.35;

  // Base translucent wing flutter
  const fastBuzz = Math.sin(time * 26) * 0.025;
  const moveWingWave = Math.sin(time * 16) * 0.15 * mw;
  const idleWingWave = Math.sin(time * 3.8) * 0.055 * (1 - mw);
  out.wingYaw = idleWingWave + moveWingWave + fastBuzz * (0.4 + 0.6 * mw + 0.8 * cw);
  out.wingLift = out.wingYaw * 0.45 + 0.08 * cw;

  // 2B. OCCASIONAL MOVEMENT WING-BEAT BURST (expressive rapid wingbeats while striding on move orders)
  const moveBeatP = input.moveWingBeatProgress ?? -1;
  if (moveBeatP >= 0 && moveBeatP <= 1 && mw > 0.01) {
    const beatEnv =
      smoothstep(0.0, 0.14, moveBeatP) *
      (1 - smoothstep(0.78, 1.0, moveBeatP)) *
      mw *
      (1 - cw * 0.85);
    const beatAngle = moveBeatP * Math.PI * 12; // 6 crisp wingbeats over 1.35s
    const flapSin = Math.sin(beatAngle);
    const flapCos = Math.cos(beatAngle);

    out.wingYaw += (0.42 + flapSin * 0.52) * beatEnv;
    out.wingLift += (0.34 + flapCos * 0.42) * beatEnv;
    out.bodyBobY += (2.8 + Math.abs(flapSin) * 1.4) * beatEnv;
    out.torsoPitch += (-0.06 + flapSin * 0.05) * beatEnv;
    out.gasterPitch += (-0.12 + flapCos * 0.06) * beatEnv;
  }

  out.mandibleSnap = 0;
  out.slashIntensity = 0;
  out.slashTilt = 0;
  out.buildGlowIntensity = 0;
  out.auraIntensity = 0;

  // 3. ROYAL BIO-WEAVING CONSTRUCTION ANIMATION (scales seamlessly from 1.6s quick builds to 5.0s staged builds)
  const buildP = input.buildProgress ?? -1;
  if (buildP >= 0 && buildP <= 1) {
    // Attenuate smoothly if player immediately starts walking or fighting
    const buildMask = (1 - mw * 0.7) * (1 - cw * 0.85);
    const env = smoothstep(0.0, 0.08, buildP) * (1 - smoothstep(0.88, 1.0, buildP)) * buildMask;
    const flourish = smoothstep(0.82, 0.91, buildP) * (1 - smoothstep(0.92, 1.0, buildP)) * buildMask;

    // Continuous lively sculpting rhythm (~1.5 Hz figure-8 claw weaving + resin channeling)
    const weavePhase = time * 9.2 + buildP * Math.PI * 2;
    const wSin = Math.sin(weavePhase);
    const wCos = Math.cos(weavePhase);

    out.torsoPitch += (-0.22 + wCos * 0.06) * env + 0.16 * flourish;
    out.torsoYaw += wSin * 0.22 * env;
    out.headPitch += (-0.14 - wSin * 0.08) * env + 0.14 * flourish;
    out.bodyBobY += (0.8 + Math.abs(wSin) * 1.1) * env;
    // Abdomen pumps gently as royal bio-resin is channeled
    out.gasterPitch += (0.14 + Math.sin(weavePhase * 1.5) * 0.12) * env;

    // Left & right clawed arms weave organically in alternating sculpting arcs, then open in a proud flourish
    out.leftArm.raise += (0.66 + wSin * 0.28) * env + 0.38 * flourish;
    out.leftArm.inwardSweep += (0.34 + wCos * 0.36) * env - 0.58 * flourish;
    out.leftArm.elbowBend += (0.28 - wSin * 0.32) * env - 0.22 * flourish;

    out.rightArm.raise += (0.66 - wSin * 0.28) * env + 0.38 * flourish;
    out.rightArm.inwardSweep += (0.34 - wCos * 0.36) * env - 0.58 * flourish;
    out.rightArm.elbowBend += (0.28 + wSin * 0.32) * env - 0.22 * flourish;

    // Wings hum with warm focus
    out.wingYaw += (0.22 + Math.sin(time * 22) * 0.10) * env;
    out.wingLift += 0.18 * env + 0.16 * flourish;
    out.mandibleSnap = Math.max(out.mandibleSnap, (0.35 + Math.abs(wSin) * 0.35) * env);

    // Shimmering royal bio-weaving halo between her claws
    out.buildGlowIntensity = Math.max(0, Math.min(1, env * (0.78 + 0.22 * Math.sin(time * 14))));
  }

  // 4. IDLE FIDGET CHOREOGRAPHIES (play only while calm & stationary; fade out instantly on any player command)
  const fType = input.fidgetType ?? -1;
  const fP = input.fidgetProgress ?? -1;
  const idleMask = (1 - mw) * (1 - cw) * (buildP >= 0 && buildP <= 1 ? 0 : 1);

  if (fType >= 0 && fP >= 0 && fP <= 1 && idleMask > 0.01) {
    const dir = input.fidgetSide ?? 1;

    if (fType === 0) {
      // FIDGET 0: UPPER-BODY SURVEY TURN (only upper torso + crowned head turn over shoulder & return; legs stay planted!)
      const turnIn = smoothstep(0.0, 0.30, fP);
      const turnOut = 1 - smoothstep(0.66, 1.0, fP);
      const lookCurve = turnIn * turnOut * idleMask;
      const glancePulse = Math.sin(fP * Math.PI * 3) * 0.06 * lookCurve;

      // Upper torso twists dramatically (~74°), crowned head adds another ~40° over the shoulder
      out.torsoYaw += dir * 1.28 * lookCurve;
      out.headYaw += dir * 0.68 * lookCurve + glancePulse;
      out.torsoPitch += 0.10 * lookCurve;
      out.torsoRoll += dir * 0.09 * lookCurve;
      out.headPitch += 0.08 * lookCurve;

      // Subtle poised claw shift accompanying the upper-body turn
      out.leftArm.raise += (dir < 0 ? 0.22 : 0.08) * lookCurve;
      out.rightArm.raise += (dir > 0 ? 0.22 : 0.08) * lookCurve;
      out.leftArm.inwardSweep += -0.14 * lookCurve;
      out.rightArm.inwardSweep += -0.14 * lookCurve;
      out.wingYaw += 0.08 * lookCurve;
    } else if (fType === 1) {
      // FIDGET 1: FULL-POWER WING STRETCH & RAPID WARM-UP BUZZ
      const stretchEnv = smoothstep(0.0, 0.18, fP) * (1 - smoothstep(0.78, 1.0, fP)) * idleMask;
      const buzzEnv = smoothstep(0.18, 0.28, fP) * (1 - smoothstep(0.68, 0.80, fP)) * idleMask;
      const rapidFlap = Math.sin(fP * Math.PI * 22);
      const rapidLift = Math.cos(fP * Math.PI * 22);

      // Massive wide wing flare + intense rapid stretch vibrations
      out.wingYaw += 0.64 * stretchEnv + rapidFlap * 0.44 * buzzEnv;
      out.wingLift += 0.48 * stretchEnv + rapidLift * 0.36 * buzzEnv;

      // Arch torso proudly, stretch forearms wide, subtle lift from wing downdraft
      out.torsoPitch += 0.18 * stretchEnv + rapidFlap * 0.04 * buzzEnv;
      out.headPitch += 0.12 * stretchEnv;
      out.bodyBobY += -0.6 * (stretchEnv - buzzEnv) + (1.4 + Math.abs(rapidFlap) * 0.9) * buzzEnv;
      out.gasterPitch += -0.16 * stretchEnv + rapidFlap * 0.09 * buzzEnv;

      out.leftArm.raise += 0.44 * stretchEnv;
      out.rightArm.raise += 0.44 * stretchEnv;
      out.leftArm.inwardSweep += -0.46 * stretchEnv;
      out.rightArm.inwardSweep += -0.46 * stretchEnv;
      out.leftArm.elbowBend += -0.22 * stretchEnv;
      out.rightArm.elbowBend += -0.22 * stretchEnv;
    } else if (fType === 2) {
      // FIDGET 2 ("Fais-moi rêver"): SOVEREIGN HOVERING ASCENT & GOLDEN ROYAL AURA FLARE!
      // Phase A: Gather power crouch (0.00 -> 0.20)
      const gather = smoothstep(0.0, 0.14, fP) * (1 - smoothstep(0.16, 0.28, fP)) * idleMask;
      // Phase B: Majestic wing-powered hover ascent (0.18 -> 0.84)
      const hover = smoothstep(0.18, 0.40, fP) * (1 - smoothstep(0.74, 0.94, fP)) * idleMask;
      // Phase C: Sovereign command arms-wide & crown aura apex (0.36 -> 0.78)
      const apex = smoothstep(0.36, 0.48, fP) * (1 - smoothstep(0.68, 0.82, fP)) * idleMask;
      // Soft cushioned landing dip (0.88 -> 1.00)
      const landDip = smoothstep(0.86, 0.93, fP) * (1 - smoothstep(0.93, 1.0, fP)) * idleMask;

      const hoverFloat = Math.sin(fP * Math.PI * 6) * 1.4 * hover;
      const hoverWingFlap = Math.sin(fP * Math.PI * 28);

      // Levitate smoothly +16 units off the cavern floor, then touch down with soft weight!
      out.bodyBobY += -1.8 * gather + (15.8 + hoverFloat) * hover - 1.4 * landDip;

      // Gather bow -> proud celestial arch at apex
      out.torsoPitch += -0.24 * gather + 0.14 * hover + 0.18 * apex - 0.10 * landDip;
      out.headPitch += -0.28 * gather + 0.26 * apex;
      out.gasterPitch += 0.16 * gather - 0.36 * hover;

      // Claws gather over sternum gem -> throw wide & skyward in Sovereign Empress Command pose!
      out.leftArm.raise += 0.34 * gather + 0.92 * apex;
      out.rightArm.raise += 0.34 * gather + 0.92 * apex;
      out.leftArm.inwardSweep += 0.56 * gather - 0.84 * apex;
      out.rightArm.inwardSweep += 0.56 * gather - 0.84 * apex;
      out.leftArm.elbowBend += 0.52 * gather - 0.34 * apex;
      out.rightArm.elbowBend += 0.52 * gather - 0.34 * apex;

      // All 4 legs tuck & dangle gracefully in mid-air while hovering
      const legSway = Math.sin(fP * Math.PI * 5) * 0.10 * hover;
      const applyHoverLeg = (leg: QueenLegPose, front: boolean, sideSign: number) => {
        leg.stepLift += -0.22 * hover;
        leg.kneeBend += 0.58 * hover + 0.18 * landDip;
        leg.forwardSwing += (front ? -0.18 : 0.16) * hover + sideSign * legSway;
      };
      applyHoverLeg(out.midLeft, true, -1);
      applyHoverLeg(out.midRight, true, 1);
      applyHoverLeg(out.hindLeft, false, -1);
      applyHoverLeg(out.hindRight, false, 1);

      // Powerful shimmering wingbeats sustaining her hover
      out.wingYaw += 0.34 * gather + (0.42 + hoverWingFlap * 0.34) * hover + 0.22 * apex;
      out.wingLift += 0.24 * gather + (0.34 + Math.cos(fP * Math.PI * 28) * 0.26) * hover + 0.18 * apex;

      // Radiant golden Sovereign aura halo & crown light burst!
      out.auraIntensity = Math.max(0, Math.min(1, apex * 1.0 + hover * 0.35));
    }
  }

  // 5. MELEE ATTACK ANIMATION (Wind-up -> Explosive Lunge & Claw Slash -> Smooth Follow-through)
  if (strikeP >= 0 && strikeP <= 1) {
    const windup = smoothstep(0.0, 0.20, strikeP) * (1 - smoothstep(0.20, 0.36, strikeP));
    const impact = smoothstep(0.22, 0.40, strikeP) * (1 - smoothstep(0.46, 0.96, strikeP));
    out.slashIntensity = smoothstep(0.24, 0.36, strikeP) * (1 - smoothstep(0.44, 0.68, strikeP));
    out.slashTilt = variant === 0 ? -1 : variant === 1 ? 1 : 0;

    out.lungeX += -3.0 * windup + 8.6 * impact;
    out.bodyBobY += 1.8 * windup - 1.4 * impact;
    out.torsoPitch += 0.30 * windup - 0.52 * impact;
    out.headPitch += 0.12 * windup - 0.26 * impact;
    out.gasterPitch += -0.22 * windup + 0.28 * impact;

    const strikeBuzz = Math.sin(strikeP * Math.PI * 10) * 0.09 * (windup + impact);
    out.wingYaw += 0.36 * windup + 0.22 * impact + strikeBuzz;
    out.wingLift += 0.30 * windup + 0.14 * impact;

    out.mandibleSnap = Math.max(0, Math.min(1, windup * 0.45 + impact * 1.0));

    out.midLeft.forwardSwing += -0.14 * windup + 0.22 * impact;
    out.midRight.forwardSwing += -0.14 * windup + 0.22 * impact;
    out.midLeft.stepLift += 0.14 * windup;
    out.midRight.stepLift += 0.14 * windup;
    out.hindLeft.forwardSwing += -0.16 * impact;
    out.hindRight.forwardSwing += -0.16 * impact;

    if (variant === 0) {
      out.torsoYaw += -0.34 * windup + 0.46 * impact;
      out.rightArm.raise += 0.92 * windup - 0.68 * impact;
      out.rightArm.inwardSweep += -0.68 * windup + 0.95 * impact;
      out.rightArm.elbowBend += 0.58 * windup - 0.52 * impact;

      out.leftArm.raise += 0.28 * windup - 0.16 * impact;
      out.leftArm.inwardSweep += -0.22 * windup - 0.18 * impact;
      out.leftArm.elbowBend += 0.22 * windup;
    } else if (variant === 1) {
      out.torsoYaw += 0.34 * windup - 0.46 * impact;
      out.leftArm.raise += 0.92 * windup - 0.68 * impact;
      out.leftArm.inwardSweep += -0.68 * windup + 0.95 * impact;
      out.leftArm.elbowBend += 0.58 * windup - 0.52 * impact;

      out.rightArm.raise += 0.28 * windup - 0.16 * impact;
      out.rightArm.inwardSweep += -0.22 * windup - 0.18 * impact;
      out.rightArm.elbowBend += 0.22 * windup;
    } else {
      out.lungeX += 2.2 * impact;
      out.torsoPitch += 0.10 * windup - 0.14 * impact;

      out.leftArm.raise += 1.05 * windup - 0.72 * impact;
      out.leftArm.inwardSweep += -0.74 * windup + 0.92 * impact;
      out.leftArm.elbowBend += 0.62 * windup - 0.58 * impact;

      out.rightArm.raise += 1.05 * windup - 0.72 * impact;
      out.rightArm.inwardSweep += -0.74 * windup + 0.92 * impact;
      out.rightArm.elbowBend += 0.62 * windup - 0.58 * impact;
    }
  }

  return out;
}
