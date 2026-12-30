/**
 * Ant Colony 3D - Resource Worker Articulated Kinematics & Animation State Machine
 *
 * Pure, zero-allocation animation evaluator for the humanoid-centauric Resource Worker:
 * - 4-leg diagonal insectoid tetrapod stride (empty & loaded with weighted backpack sway)
 * - Dedicated Harvest Animation: crouches over food node, rapid alternating claw-scooping
 *   & mandible chomping, then swings a golden food nugget up over her shoulder into her
 *   back leather satchel as the satchel swells full!
 * - Dedicated Deposit Animation: braces hind legs, bows forward toward the nest, reaches
 *   back to tip her leather satchel forward, and visibly pours golden food chunks out of
 *   the backpack into the nest as the satchel empties!
 * - Calm living idle breathing & subtle antenna twitch.
 */

export const WORKER_HARVEST_DURATION = 0.78;
export const WORKER_DEPOSIT_DURATION = 0.66;

export interface WorkerLegPose {
  forwardSwing: number;
  stepLift: number;
  kneeBend: number;
}

export interface WorkerArmPose {
  /** Positive raises arm up, negative dips toward ground */
  raise: number;
  /** Positive sweeps arm inward across chest/mouth */
  inwardSweep: number;
  /** Elbow bend around Z */
  elbowBend: number;
}

export interface WorkerAnimInput {
  time: number;
  walkPhase: number;
  /** Smoothed 0..1 locomotion blend */
  moveWeight: number;
  /** 0 when empty, >0..1 when carrying food in back satchel */
  carryRatio: number;
  /** -1 when inactive, 0..1 normalized progress of harvest animation */
  harvestProgress: number;
  /** -1 when inactive, 0..1 normalized progress of deposit animation */
  depositProgress: number;
  /** True when worker is attacking/digging */
  isAttacking: boolean;
}

export interface WorkerAnimPose {
  bodyBobY: number;
  lungeX: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  headPitch: number;
  headYaw: number;
  gasterPitch: number;
  antennaTwitch: number;
  mandibleSnap: number;
  midLeft: WorkerLegPose;
  midRight: WorkerLegPose;
  hindLeft: WorkerLegPose;
  hindRight: WorkerLegPose;
  leftArm: WorkerArmPose;
  rightArm: WorkerArmPose;
  /** Rotation around Z tilting the leather backpack forward/back */
  backpackPitch: number;
  /** Rotation around X swaying the loaded backpack slightly side-to-side */
  backpackSwayX: number;
  /** Vertical bounce offset on the backpack when a food nugget drops inside */
  backpackBounceY: number;
  /** Visible scale (0..1.18) of the golden food cluster overflowing the open back satchel */
  backpackFoodScale: number;
  /** Floating golden food nugget lifted from claws over shoulder into backpack during harvest */
  scoopNuggetVisible: boolean;
  scoopNuggetX: number;
  scoopNuggetY: number;
  scoopNuggetZ: number;
  scoopNuggetScale: number;
  /** Golden food cascade pouring forward out of the tipped backpack during deposit */
  depositPourVisible: boolean;
  depositPourProgress: number;
}

export function createWorkerAnimPose(): WorkerAnimPose {
  return {
    bodyBobY: 0,
    lungeX: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    headPitch: 0,
    headYaw: 0,
    gasterPitch: 0,
    antennaTwitch: 0,
    mandibleSnap: 0,
    midLeft: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    midRight: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    hindLeft: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    hindRight: { forwardSwing: 0, stepLift: 0, kneeBend: 0 },
    leftArm: { raise: 0, inwardSweep: 0, elbowBend: 0 },
    rightArm: { raise: 0, inwardSweep: 0, elbowBend: 0 },
    backpackPitch: 0,
    backpackSwayX: 0,
    backpackBounceY: 0,
    backpackFoodScale: 0,
    scoopNuggetVisible: false,
    scoopNuggetX: 0,
    scoopNuggetY: 0,
    scoopNuggetZ: 0,
    scoopNuggetScale: 0,
    depositPourVisible: false,
    depositPourProgress: 0,
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function evaluateWalkingLeg(phase: number, moveW: number, out: WorkerLegPose): void {
  const swing = Math.sin(phase);
  const liftRaw = Math.max(0, Math.cos(phase));
  const lift = liftRaw * liftRaw;
  out.forwardSwing = swing * 0.36 * moveW;
  out.stepLift = lift * 0.32 * moveW;
  out.kneeBend = lift * 0.28 * moveW - Math.max(0, -swing) * 0.08 * moveW;
}

/**
 * Evaluates the Resource Worker's full body, limbs, stitched back satchel,
 * harvest scoop-and-load arc, and deposit tip-and-pour animation into `out` (0 allocations).
 */
export function evaluateWorkerPose(input: WorkerAnimInput, out: WorkerAnimPose): WorkerAnimPose {
  const t = input.time;
  const moveW = clamp01(input.moveWeight);
  const carry = clamp01(input.carryRatio);
  const harvestP = input.harvestProgress >= 0 && input.harvestProgress <= 1 ? input.harvestProgress : -1;
  const depositP = input.depositProgress >= 0 && input.depositProgress <= 1 ? input.depositProgress : -1;

  // Suppress walk gait slightly during active grounded harvest/deposit poses so feet stay planted
  const actionSuppress =
    harvestP >= 0
      ? 1 - Math.sin(harvestP * Math.PI) * 0.85
      : depositP >= 0
        ? 1 - Math.sin(depositP * Math.PI) * 0.9
        : 1;
  const effMoveW = moveW * actionSuppress;

  const breath = Math.sin(t * 2.5);
  const stride = input.walkPhase * 1.18;

  // 1. BASE 4-LEG DIAGONAL TETRAPOD GAIT (midLeft+hindRight vs midRight+hindLeft)
  evaluateWalkingLeg(stride, effMoveW, out.midLeft);
  evaluateWalkingLeg(stride + Math.PI, effMoveW, out.midRight);
  evaluateWalkingLeg(stride + Math.PI, effMoveW, out.hindLeft);
  evaluateWalkingLeg(stride, effMoveW, out.hindRight);

  const walkBob = Math.abs(Math.sin(stride)) * 1.15 * effMoveW;
  const idleBob = breath * 0.32 * (1 - effMoveW);

  // Loaded workers lean slightly forward to carry the weight of their golden backpack
  out.bodyBobY = walkBob + idleBob - carry * 0.25 * effMoveW;
  out.lungeX = 0;
  out.torsoPitch = -0.05 - effMoveW * (0.11 + carry * 0.08) + breath * 0.025 * (1 - effMoveW);
  out.torsoYaw = Math.sin(stride) * 0.09 * effMoveW;
  out.torsoRoll = Math.cos(stride) * (0.045 + carry * 0.035) * effMoveW;
  out.headPitch = 0.04 + breath * 0.035 - effMoveW * 0.05;
  out.headYaw = Math.sin(t * 1.6) * 0.08 * (1 - effMoveW);
  out.gasterPitch = 0.06 + breath * 0.03 - effMoveW * 0.06 + Math.sin(stride * 2) * 0.04 * effMoveW;
  out.antennaTwitch = Math.sin(t * 4.2) * 0.14 + Math.sin(t * 9.3) * 0.05;
  out.mandibleSnap = input.isAttacking ? Math.abs(Math.sin(t * 16)) * 0.75 : Math.max(0, Math.sin(t * 3.1)) * 0.08;

  // Base agile foraging arm swing
  const armStride = Math.sin(stride) * 0.24 * effMoveW;
  out.leftArm.raise = -0.14 + armStride + breath * 0.04;
  out.leftArm.inwardSweep = 0.16 + Math.max(0, armStride) * 0.22;
  out.leftArm.elbowBend = 0.22 + effMoveW * 0.16;

  out.rightArm.raise = -0.14 - armStride + breath * 0.04;
  out.rightArm.inwardSweep = 0.16 + Math.max(0, -armStride) * 0.22;
  out.rightArm.elbowBend = 0.22 + effMoveW * 0.16;

  // Base backpack state (empty vs full of golden nuggets on her back)
  out.backpackPitch = carry * 0.05 + Math.sin(stride * 2) * (0.035 + carry * 0.045) * effMoveW;
  out.backpackSwayX = Math.cos(stride) * (0.03 + carry * 0.075) * effMoveW;
  out.backpackBounceY = Math.abs(Math.sin(stride)) * (0.15 + carry * 0.35) * effMoveW;
  out.backpackFoodScale = carry > 0 ? 0.68 + carry * 0.34 : 0;

  out.scoopNuggetVisible = false;
  out.scoopNuggetX = 0;
  out.scoopNuggetY = 0;
  out.scoopNuggetZ = 0;
  out.scoopNuggetScale = 0;

  out.depositPourVisible = false;
  out.depositPourProgress = 0;

  // 2. DEDICATED HARVEST ANIMATION (Crouch -> Rapid Claw Scoop -> Over-Shoulder Toss Into Back Satchel)
  if (harvestP >= 0) {
    // Phase A (0.00 -> 0.44): Crouch forward over food node, rapid alternating claw-scooping & mandible chomping
    // Phase B (0.44 -> 0.78): Scoop golden nugget up & toss cleanly over her shoulder into the open backpack
    // Phase C (0.78 -> 1.00): Backpack catches the nugget with a juicy settle bounce & fills to brimming!
    const crouchEnv =
      harvestP < 0.48
        ? smoothstep(0.0, 0.16, harvestP)
        : 1 - smoothstep(0.48, 0.88, harvestP);
    const tossEnv =
      harvestP >= 0.40 && harvestP <= 0.86
        ? Math.sin(clamp01((harvestP - 0.40) / 0.46) * Math.PI)
        : 0;
    const landBounce =
      harvestP >= 0.68
        ? Math.sin(clamp01((harvestP - 0.68) / 0.32) * Math.PI)
        : 0;

    // Rapid alternating scoop cycles during Phase A
    const scoopWave = harvestP < 0.50 ? Math.sin(harvestP * Math.PI * 6.0) : 0;

    out.bodyBobY -= crouchEnv * 1.85;
    out.lungeX += crouchEnv * 2.4 - tossEnv * 0.8;
    out.torsoPitch = lerp(out.torsoPitch, -0.44, crouchEnv) + tossEnv * 0.24;
    out.torsoYaw += scoopWave * 0.20 * crouchEnv;
    out.headPitch = lerp(out.headPitch, -0.34, crouchEnv) + tossEnv * 0.22;
    out.gasterPitch = lerp(out.gasterPitch, 0.24, crouchEnv) - tossEnv * 0.12;
    out.antennaTwitch = Math.sin(harvestP * Math.PI * 8) * 0.32;
    out.mandibleSnap = crouchEnv * (0.45 + 0.55 * Math.abs(Math.sin(harvestP * Math.PI * 7.5)));

    // Plant legs slightly wider to brace during harvest crouch
    out.midLeft.stepLift += crouchEnv * 0.08;
    out.midRight.stepLift += crouchEnv * 0.08;
    out.midLeft.kneeBend += crouchEnv * 0.22;
    out.midRight.kneeBend += crouchEnv * 0.22;

    // Clawed harvesting arms: reach low & alternate scooping, then fling up over shoulders to load backpack!
    const scoopDipL = -0.48 + Math.max(0, scoopWave) * 0.32;
    const scoopDipR = -0.48 + Math.max(0, -scoopWave) * 0.32;
    const tossRaise = tossEnv * 1.52;

    out.leftArm.raise = lerp(out.leftArm.raise, scoopDipL, crouchEnv) + tossRaise;
    out.rightArm.raise = lerp(out.rightArm.raise, scoopDipR, crouchEnv) + tossRaise;
    out.leftArm.inwardSweep = lerp(out.leftArm.inwardSweep, 0.42, crouchEnv) + tossEnv * 0.22;
    out.rightArm.inwardSweep = lerp(out.rightArm.inwardSweep, 0.42, crouchEnv) + tossEnv * 0.22;
    out.leftArm.elbowBend = lerp(out.leftArm.elbowBend, 0.52, crouchEnv) + tossEnv * 0.45;
    out.rightArm.elbowBend = lerp(out.rightArm.elbowBend, 0.52, crouchEnv) + tossEnv * 0.45;

    // Scooped golden food nugget trajectory (upperTorsoPivot local coordinates):
    // Claws in front-low -> lifts high over head -> drops right into open top of back satchel!
    if (harvestP >= 0.26 && harvestP <= 0.78) {
      const arcT = clamp01((harvestP - 0.26) / 0.52);
      // Quadratic Bezier: P0 = claws (13.5, 2.0), P1 = high apex over head (6.5, 23.0), P2 = satchel mouth (-3.8, 13.5)
      const inv = 1 - arcT;
      out.scoopNuggetVisible = true;
      out.scoopNuggetX = inv * inv * 13.5 + 2 * inv * arcT * 6.5 + arcT * arcT * -3.8;
      out.scoopNuggetY = inv * inv * 2.0 + 2 * inv * arcT * 23.0 + arcT * arcT * 13.5;
      out.scoopNuggetZ = Math.sin(arcT * Math.PI) * 0.8;
      out.scoopNuggetScale =
        smoothstep(0.0, 0.16, arcT) * (1 - smoothstep(0.84, 1.0, arcT)) * 1.15;
    }

    // Satchel swells from empty/partial -> brimming golden pop right as nugget lands at p = 0.70!
    const fillReveal = smoothstep(0.58, 0.76, harvestP);
    out.backpackFoodScale = Math.max(0.18 * smoothstep(0.1, 0.4, harvestP), fillReveal * (1.02 + landBounce * 0.16));
    out.backpackPitch += landBounce * 0.18;
    out.backpackBounceY -= landBounce * 0.95;
  }

  // 3. DEDICATED DEPOSIT ANIMATION (Brace -> Bow Forward -> Tip Back Satchel -> Pour Golden Food Into Nest)
  if (depositP >= 0) {
    // Phase A (0.00 -> 0.34): Lean forward toward nest, reach both arms back toward backpack straps
    // Phase B (0.34 -> 0.82): Tip backpack forward so golden nuggets cascade out into the nest while satchel empties
    // Phase C (0.82 -> 1.00): Straighten back up with crisp unloaded bounce
    const bowEnv =
      depositP < 0.32
        ? smoothstep(0.0, 0.32, depositP)
        : depositP < 0.76
          ? 1.0
          : 1 - smoothstep(0.76, 1.0, depositP);
    const tipEnv =
      depositP >= 0.24 && depositP <= 0.86
        ? Math.sin(clamp01((depositP - 0.24) / 0.62) * Math.PI)
        : 0;
    const shake = depositP >= 0.34 && depositP <= 0.74 ? Math.sin(depositP * Math.PI * 10) * 0.08 : 0;

    out.bodyBobY -= bowEnv * 1.45;
    out.lungeX += bowEnv * 2.1;
    out.torsoPitch = lerp(out.torsoPitch, -0.52, bowEnv);
    out.torsoRoll += shake;
    out.headPitch = lerp(out.headPitch, -0.26, bowEnv);
    out.gasterPitch = lerp(out.gasterPitch, 0.28, bowEnv);
    out.antennaTwitch = Math.sin(depositP * Math.PI * 5) * 0.22;
    out.mandibleSnap = bowEnv * 0.18;

    // Brace front/hind legs during forward bow
    out.hindLeft.kneeBend += bowEnv * 0.18;
    out.hindRight.kneeBend += bowEnv * 0.18;
    out.midLeft.forwardSwing += bowEnv * 0.14;
    out.midRight.forwardSwing += bowEnv * 0.14;

    // Reach both clawed forearms up & slightly back to tip/shake the leather backpack straps forward!
    out.leftArm.raise = lerp(out.leftArm.raise, 1.18, bowEnv) + tipEnv * 0.28;
    out.rightArm.raise = lerp(out.rightArm.raise, 1.18, bowEnv) + tipEnv * 0.28;
    out.leftArm.inwardSweep = lerp(out.leftArm.inwardSweep, -0.24, bowEnv);
    out.rightArm.inwardSweep = lerp(out.rightArm.inwardSweep, -0.24, bowEnv);
    out.leftArm.elbowBend = lerp(out.leftArm.elbowBend, 0.75, bowEnv);
    out.rightArm.elbowBend = lerp(out.rightArm.elbowBend, 0.75, bowEnv);

    // Backpack tips strongly forward (-Z rotation pitches top toward +X front!) and shakes gently to unload
    out.backpackPitch = -tipEnv * 0.72 + shake * 1.1;
    out.backpackSwayX = shake * 1.4;
    out.backpackBounceY += tipEnv * 0.85;

    // Golden nuggets visibly pour forward out of the tipped satchel into the nest!
    if (depositP >= 0.28 && depositP <= 0.88) {
      out.depositPourVisible = true;
      out.depositPourProgress = clamp01((depositP - 0.28) / 0.60);
    }

    // Keep golden food visible inside the satchel during wind-up, then empty cleanly during the pour!
    const remainingDuringPour = 1 - smoothstep(0.32, 0.78, depositP);
    out.backpackFoodScale = Math.max(out.backpackFoodScale, remainingDuringPour * 1.04);
  }

  return out;
}
