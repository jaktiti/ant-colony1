import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKER_HARVEST_DURATION,
  WORKER_DEPOSIT_DURATION,
  createWorkerAnimPose,
  evaluateWorkerPose,
} from './workerAnimation';

test('empty idle worker has empty back satchel and calm grounded posture', () => {
  const pose = createWorkerAnimPose();
  evaluateWorkerPose(
    {
      time: 1.2,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 0,
      harvestProgress: -1,
      depositProgress: -1,
      isAttacking: false,
    },
    pose
  );

  assert.equal(pose.backpackFoodScale, 0);
  assert.equal(pose.scoopNuggetVisible, false);
  assert.equal(pose.depositPourVisible, false);
  assert.ok(Math.abs(pose.bodyBobY) < 0.5);
  assert.ok(Math.abs(pose.midLeft.forwardSwing) < 0.01);
});

test('carrying worker displays golden food on back satchel with 4-leg tetrapod gait and weighted sway', () => {
  const emptyWalk = createWorkerAnimPose();
  const loadedWalk = createWorkerAnimPose();

  evaluateWorkerPose(
    {
      time: 2.0,
      walkPhase: 1.1,
      moveWeight: 1,
      carryRatio: 0,
      harvestProgress: -1,
      depositProgress: -1,
      isAttacking: false,
    },
    emptyWalk
  );

  evaluateWorkerPose(
    {
      time: 2.0,
      walkPhase: 1.1,
      moveWeight: 1,
      carryRatio: 1,
      harvestProgress: -1,
      depositProgress: -1,
      isAttacking: false,
    },
    loadedWalk
  );

  assert.equal(emptyWalk.backpackFoodScale, 0);
  assert.ok(loadedWalk.backpackFoodScale >= 0.95, 'Loaded worker must show brimming food nuggets on back satchel');
  // Diagonal tetrapod stride: midLeft and hindRight move in phase, opposing midRight and hindLeft
  assert.ok(
    Math.sign(loadedWalk.midLeft.forwardSwing) === Math.sign(loadedWalk.hindRight.forwardSwing) &&
      Math.sign(loadedWalk.midLeft.forwardSwing) === -Math.sign(loadedWalk.midRight.forwardSwing),
    '4-leg diagonal tetrapod gait must alternate opposing leg pairs'
  );
  // Loaded backpack sways and leans slightly more than empty backpack
  assert.ok(Math.abs(loadedWalk.backpackSwayX) > Math.abs(emptyWalk.backpackSwayX));
  assert.ok(loadedWalk.torsoPitch < emptyWalk.torsoPitch);
});

test('harvest animation crouches to scoop, arcs golden nugget over shoulder, and fills back satchel', () => {
  const scoopPose = createWorkerAnimPose();
  const tossPose = createWorkerAnimPose();
  const landedPose = createWorkerAnimPose();

  evaluateWorkerPose(
    {
      time: 3.0,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 1,
      harvestProgress: 0.22,
      depositProgress: -1,
      isAttacking: false,
    },
    scoopPose
  );

  evaluateWorkerPose(
    {
      time: 3.3,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 1,
      harvestProgress: 0.56,
      depositProgress: -1,
      isAttacking: false,
    },
    tossPose
  );

  evaluateWorkerPose(
    {
      time: 3.6,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 1,
      harvestProgress: 0.82,
      depositProgress: -1,
      isAttacking: false,
    },
    landedPose
  );

  assert.ok(WORKER_HARVEST_DURATION > 0.5);
  assert.ok(scoopPose.torsoPitch < -0.3, 'Worker must crouch forward over resource during harvest scoop');
  assert.ok(scoopPose.mandibleSnap > 0.3, 'Mandibles should snap energetically while harvesting');
  assert.equal(tossPose.scoopNuggetVisible, true, 'Scooped golden nugget must be visible arcing over shoulder');
  assert.ok(tossPose.scoopNuggetY > 12, 'Scooped nugget should arc high above shoulder toward backpack');
  assert.ok(tossPose.leftArm.raise > 0.7 && tossPose.rightArm.raise > 0.7, 'Arms should lift over shoulder to load satchel');
  assert.ok(
    landedPose.backpackFoodScale > scoopPose.backpackFoodScale,
    'Backpack food should swell full as scooped nugget drops in'
  );
});

test('deposit animation bows forward, tips back satchel, pours golden nuggets, and empties backpack', () => {
  const startPose = createWorkerAnimPose();
  const pourPose = createWorkerAnimPose();
  const endPose = createWorkerAnimPose();

  evaluateWorkerPose(
    {
      time: 4.0,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 0, // Engine already transferred food at t = 0
      harvestProgress: -1,
      depositProgress: 0.18,
      isAttacking: false,
    },
    startPose
  );

  evaluateWorkerPose(
    {
      time: 4.3,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 0,
      harvestProgress: -1,
      depositProgress: 0.55,
      isAttacking: false,
    },
    pourPose
  );

  evaluateWorkerPose(
    {
      time: 4.6,
      walkPhase: 0,
      moveWeight: 0,
      carryRatio: 0,
      harvestProgress: -1,
      depositProgress: 0.92,
      isAttacking: false,
    },
    endPose
  );

  assert.ok(WORKER_DEPOSIT_DURATION > 0.45);
  assert.ok(startPose.backpackFoodScale > 0.9, 'Satchel stays visually full during deposit wind-up even after instant transfer');
  assert.ok(pourPose.torsoPitch < -0.4, 'Worker must bow forward toward nest during deposit');
  assert.ok(pourPose.backpackPitch < -0.45, 'Backpack must tip strongly forward to unload food');
  assert.equal(pourPose.depositPourVisible, true, 'Golden food cascade must pour forward out of backpack');
  assert.ok(pourPose.depositPourProgress > 0.3 && pourPose.depositPourProgress < 0.7);
  assert.ok(endPose.backpackFoodScale < 0.05, 'Backpack must be visually empty by end of deposit');
  assert.equal(endPose.depositPourVisible, false);
});
