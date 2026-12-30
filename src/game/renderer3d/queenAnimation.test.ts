import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createQueenAnimPose,
  evaluateClassicQueenPose,
  getNextMoveWingBeatDelay,
  shouldTriggerMoveOrderWingBeat,
} from './queenAnimation';

test('Classic Queen walking gait moves all 4 legs with alternating diagonal tetrapod phase', () => {
  const pose = createQueenAnimPose();

  // Idle: all 4 legs grounded and neutral
  evaluateClassicQueenPose(
    {
      time: 1.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
    },
    pose
  );
  assert.equal(pose.midLeft.forwardSwing, 0);
  assert.equal(pose.midRight.forwardSwing, 0);
  assert.equal(pose.midLeft.stepLift, 0);
  assert.equal(pose.hindLeft.stepLift, 0);

  // Moving at phase = PI/2: midLeft swings forward while midRight pushes backward
  evaluateClassicQueenPose(
    {
      time: 1.0,
      walkPhase: Math.PI * 0.5,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
    },
    pose
  );
  assert.ok(pose.midLeft.forwardSwing > 0.35, `midLeft should swing forward, got ${pose.midLeft.forwardSwing}`);
  assert.ok(pose.midRight.forwardSwing < -0.35, `midRight should push backward, got ${pose.midRight.forwardSwing}`);
  assert.ok(pose.hindRight.forwardSwing > 0.30, `hindRight diagonal partner should swing forward`);
  assert.ok(pose.hindLeft.forwardSwing < -0.30, `hindLeft diagonal partner should push backward`);

  // Moving at phase = 0: midLeft is lifting off ground while midRight is planted on ground
  evaluateClassicQueenPose(
    {
      time: 1.0,
      walkPhase: 0,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
    },
    pose
  );
  assert.ok(pose.midLeft.stepLift > 0.25, `midLeft should lift during swing phase, got ${pose.midLeft.stepLift}`);
  assert.ok(pose.midLeft.kneeBend > 0.30, `midLeft knee should bend on lift`);
  assert.equal(pose.midRight.stepLift, 0, 'midRight should remain planted during stance phase');
});

test('Classic Queen melee attack animates distinct wind-up, forward lunge + claw slash, and recovery', () => {
  const windupPose = createQueenAnimPose();
  const impactPose = createQueenAnimPose();
  const recoverPose = createQueenAnimPose();

  evaluateClassicQueenPose(
    {
      time: 2.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 1,
      strikeProgress: 0.2,
      strikeVariant: 0,
      isDigging: false,
    },
    windupPose
  );
  assert.ok(windupPose.rightArm.raise > 0.8, `right claw should raise high on wind-up, got ${windupPose.rightArm.raise}`);
  assert.ok(windupPose.rightArm.inwardSweep < -0.5, `right claw should open wide on wind-up`);
  assert.ok(windupPose.torsoPitch > 0.05, `torso should rear back on wind-up`);

  evaluateClassicQueenPose(
    {
      time: 2.1,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 1,
      strikeProgress: 0.42,
      strikeVariant: 0,
      isDigging: false,
    },
    impactPose
  );
  assert.ok(impactPose.lungeX > 5.0, `Queen should lunge forward on melee impact, got ${impactPose.lungeX}`);
  assert.ok(impactPose.torsoPitch < -0.35, `torso should pitch fiercely forward on impact`);
  assert.ok(impactPose.rightArm.inwardSweep > 0.5, `right claw should slash inward across target`);
  assert.ok(impactPose.mandibleSnap > 0.8, `mandibles should snap on melee impact`);
  assert.ok(impactPose.slashIntensity > 0.7, `slash arc should flash brightly on melee impact, got ${impactPose.slashIntensity}`);

  const twinPose = createQueenAnimPose();
  evaluateClassicQueenPose(
    {
      time: 2.1,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 1,
      strikeProgress: 0.42,
      strikeVariant: 2,
      isDigging: false,
    },
    twinPose
  );
  assert.ok(twinPose.leftArm.inwardSweep > 0.5 && twinPose.rightArm.inwardSweep > 0.5, 'Twin rend should slash both claws');
  assert.ok(twinPose.lungeX > impactPose.lungeX, 'Twin rend should have deeper lunge');
  assert.equal(twinPose.slashTilt, 0, 'Twin rend should trigger crossed X-slash tilt');

  evaluateClassicQueenPose(
    {
      time: 2.5,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 1,
      strikeProgress: 1.0,
      strikeVariant: 0,
      isDigging: false,
    },
    recoverPose
  );
  assert.equal(recoverPose.lungeX, 0);
  assert.equal(recoverPose.mandibleSnap, 0);
  assert.equal(recoverPose.slashIntensity, 0);
});

test('Classic Queen construction animation weaves both clawed arms and lights up the bio-weaving halo', () => {
  const poseA = createQueenAnimPose();
  const poseB = createQueenAnimPose();

  evaluateClassicQueenPose(
    {
      time: 5.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      buildProgress: 0.25,
    },
    poseA
  );
  evaluateClassicQueenPose(
    {
      time: 5.3,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      buildProgress: 0.42,
    },
    poseB
  );

  assert.ok(poseA.buildGlowIntensity > 0.5, `build glow should shine while constructing, got ${poseA.buildGlowIntensity}`);
  assert.ok(poseA.leftArm.raise > 0.3 && poseA.rightArm.raise > 0.2, 'both forearms should be raised sculpting');
  assert.ok(Math.abs(poseA.leftArm.raise - poseB.leftArm.raise) > 0.15, 'sculpting arms should weave dynamically over time');
  assert.ok(poseA.torsoPitch < -0.1, 'Queen should lean into her construction work');
});

test('Classic Queen idle fidgets cover upper-body survey turn, full-power wing stretch, and Sovereign hovering ascent', () => {
  // Fidget 0: Upper-body look-back survey (only upper torso + head turn; legs stay completely planted!)
  const surveyMid = createQueenAnimPose();
  const surveyEnd = createQueenAnimPose();
  evaluateClassicQueenPose(
    {
      time: 10.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 0,
      fidgetProgress: 0.48,
      fidgetSide: 1,
    },
    surveyMid
  );
  assert.ok(surveyMid.torsoYaw > 1.0, `upper torso should rotate over shoulder, got ${surveyMid.torsoYaw}`);
  assert.ok(surveyMid.headYaw > 0.5, `head should look further over shoulder, got ${surveyMid.headYaw}`);
  assert.equal(surveyMid.midLeft.forwardSwing, 0, 'walking legs must remain stationary during upper-body turn');
  assert.equal(surveyMid.hindRight.stepLift, 0, 'hind legs must remain planted during upper-body turn');

  evaluateClassicQueenPose(
    {
      time: 12.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 0,
      fidgetProgress: 1.0,
      fidgetSide: 1,
    },
    surveyEnd
  );
  assert.equal(surveyEnd.torsoYaw, 0, 'upper torso must return cleanly to starting pose');

  // Fidget 1: Full-power wing stretch & buzz
  const wingPeak = createQueenAnimPose();
  const wingOpposite = createQueenAnimPose();
  evaluateClassicQueenPose(
    {
      time: 14.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 1,
      fidgetProgress: 0.43,
    },
    wingPeak
  );
  evaluateClassicQueenPose(
    {
      time: 14.1,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 1,
      fidgetProgress: 0.475,
    },
    wingOpposite
  );
  assert.ok(Math.max(wingPeak.wingYaw, wingOpposite.wingYaw) > 0.75, 'wings should stretch wide at full power');
  assert.ok(Math.abs(wingPeak.wingYaw - wingOpposite.wingYaw) > 0.35, 'wings should buzz rapidly during stretch');

  // Fidget 2: Sovereign hovering ascent & golden royal aura
  const ascendApex = createQueenAnimPose();
  const ascendLanded = createQueenAnimPose();
  evaluateClassicQueenPose(
    {
      time: 20.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 2,
      fidgetProgress: 0.56,
    },
    ascendApex
  );
  assert.ok(ascendApex.bodyBobY > 12, `Queen should hover high off the floor at apex, got ${ascendApex.bodyBobY}`);
  assert.ok(ascendApex.auraIntensity > 0.9, `Sovereign golden aura should flare brightly at apex, got ${ascendApex.auraIntensity}`);
  assert.ok(ascendApex.leftArm.raise > 0.8 && ascendApex.rightArm.raise > 0.8, 'both claws should rise wide in Sovereign command pose');
  assert.ok(ascendApex.midLeft.kneeBend > 0.4, 'legs should tuck gracefully in mid-air while hovering');

  evaluateClassicQueenPose(
    {
      time: 24.0,
      walkPhase: 0,
      moveWeight: 0,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      fidgetType: 2,
      fidgetProgress: 1.0,
    },
    ascendLanded
  );
  assert.equal(ascendLanded.auraIntensity, 0, 'aura should fade completely after touchdown');
  assert.ok(Math.abs(ascendLanded.bodyBobY) < 0.6, 'Queen should touch down cleanly on ground');
});

test('Classic Queen occasional movement wing-beat flares wings rapidly during walking and follows a natural intermittent cadence', () => {
  const normalWalk = createQueenAnimPose();
  const wingBeatUp = createQueenAnimPose();
  const wingBeatDown = createQueenAnimPose();
  const wingBeatEnd = createQueenAnimPose();

  evaluateClassicQueenPose(
    {
      time: 4.0,
      walkPhase: 1.2,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      moveWingBeatProgress: -1,
    },
    normalWalk
  );

  // Mid-burst peak (sin(4.5 * PI) = +1 at p = 4.5 / 12) vs trough (sin(3.5 * PI) = -1 at p = 3.5 / 12)
  evaluateClassicQueenPose(
    {
      time: 4.0,
      walkPhase: 1.2,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      moveWingBeatProgress: 4.5 / 12,
    },
    wingBeatUp
  );
  evaluateClassicQueenPose(
    {
      time: 4.0,
      walkPhase: 1.2,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      moveWingBeatProgress: 3.5 / 12,
    },
    wingBeatDown
  );
  evaluateClassicQueenPose(
    {
      time: 4.0,
      walkPhase: 1.2,
      moveWeight: 1,
      combatWeight: 0,
      strikeProgress: -1,
      strikeVariant: 0,
      isDigging: false,
      moveWingBeatProgress: 1.0,
    },
    wingBeatEnd
  );

  assert.ok(
    wingBeatUp.wingYaw > normalWalk.wingYaw + 0.7,
    `wings should flare wide on up-stroke during movement wing-beat, got ${wingBeatUp.wingYaw} vs ${normalWalk.wingYaw}`
  );
  assert.ok(
    Math.abs(wingBeatUp.wingYaw - wingBeatDown.wingYaw) > 0.7,
    'wings should oscillate strongly between up-stroke and down-stroke'
  );
  assert.ok(
    wingBeatUp.bodyBobY > normalWalk.bodyBobY + 2.0,
    'movement wing-beat should give subtle aerodynamic buoyancy lift'
  );
  assert.equal(wingBeatEnd.wingYaw, normalWalk.wingYaw, 'wing-beat must blend cleanly back to normal walk at progress = 1');

  // Verify occasional trigger cadence (triggers on some move orders, not every single one)
  const triggers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => shouldTriggerMoveOrderWingBeat(n));
  const triggerCount = triggers.filter(Boolean).length;
  assert.equal(triggers[0], true, 'first move order triggers a visible wing-beat');
  assert.equal(triggers[1], false, 'second move order walks normally without flapping');
  assert.ok(triggerCount >= 3 && triggerCount <= 5, `wing-beat should be occasional (~40%), got ${triggerCount}/10`);

  const delays = [0, 1, 2, 3].map((i) => getNextMoveWingBeatDelay(i));
  assert.ok(new Set(delays).size >= 3, 'mid-walk wing-beat intervals should vary naturally');
});

