/**
 * Unit tests for Defensive Turret pure procedural kinematics (turretAnimation.ts).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTurretIdleSweepYaw,
  createTurretAnimPose,
  evaluateTurretPose,
  TURRET_ATTACK_DURATION,
  TURRET_IDLE_SWEEP_MAX_RAD,
  TURRET_IDLE_SWEEP_PERIOD,
  wrapAngleDelta,
} from './turretAnimation';

test('Idle turret sweeps cleanly from left to right and back within angular bounds', () => {
  const yStart = computeTurretIdleSweepYaw(0, 0);
  const yMid = computeTurretIdleSweepYaw(TURRET_IDLE_SWEEP_PERIOD * 0.42, 0);
  const yEnd = computeTurretIdleSweepYaw(TURRET_IDLE_SWEEP_PERIOD * 0.92, 0);

  assert.ok(yStart < -0.8, `Expected left sweep near -max, got ${yStart}`);
  assert.ok(yMid > 0.8, `Expected right sweep near +max, got ${yMid}`);
  assert.ok(yEnd < -0.8, `Expected return back left near -max, got ${yEnd}`);

  // Verify sweep stays strictly within [-MAX, +MAX] across full cycle
  for (let i = 0; i <= 50; i++) {
    const yaw = computeTurretIdleSweepYaw((i / 50) * TURRET_IDLE_SWEEP_PERIOD, 1.3);
    assert.ok(
      Math.abs(yaw) <= TURRET_IDLE_SWEEP_MAX_RAD + 1e-6,
      `Sweep yaw ${yaw} exceeded bound ${TURRET_IDLE_SWEEP_MAX_RAD}`
    );
  }
});

test('Turret tracks target across -PI/+PI wrap seam via shortest angular path', () => {
  assert.ok(Math.abs(wrapAngleDelta(Math.PI * 1.9) - -Math.PI * 0.1) < 1e-5);

  const pose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 1.0,
      dt: 0.05,
      seedOffset: 0,
      hasTarget: true,
      targetYaw: -Math.PI + 0.1,
      currentYaw: Math.PI - 0.1,
      attackElapsed: -1,
      isUpgrading: false,
    },
    pose
  );

  // Shortest turn from +PI-0.1 to -PI+0.1 is positive (+0.2 rad crossing PI), not turning backwards through 0
  assert.ok(pose.headYaw > Math.PI - 0.1, `Expected shortest-arc positive step, got ${pose.headYaw}`);
});

test('Attack pose triggers barrel recoil, upward head kick, pincer jaw spread, sac flare, and muzzle flash then recovers', () => {
  const idlePose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 2.0,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: true,
      targetYaw: 0.4,
      currentYaw: 0.4,
      attackElapsed: -1,
      isUpgrading: false,
    },
    idlePose
  );

  assert.equal(idlePose.barrelRecoilX, 0);
  assert.equal(idlePose.muzzleFlashOpacity, 0);

  const peakPose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 2.06,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: true,
      targetYaw: 0.4,
      currentYaw: 0.4,
      attackElapsed: 0.06,
      isUpgrading: false,
    },
    peakPose
  );

  assert.ok(peakPose.barrelRecoilX < -3.0, `Expected strong negative X recoil, got ${peakPose.barrelRecoilX}`);
  assert.ok(peakPose.headPitch > idlePose.headPitch + 0.05, 'Expected upward head pitch kick on fire');
  assert.ok(peakPose.jawSpread > idlePose.jawSpread + 0.25, 'Expected muzzle pincer jaws to snap wide open');
  assert.ok(peakPose.sacGlowIntensity > idlePose.sacGlowIntensity + 1.0, 'Expected rear bio-sacs to flare');
  assert.ok(peakPose.muzzleFlashOpacity > 0.35 && peakPose.muzzleFlashScale > 0.8, 'Expected visible muzzle flash');

  // Post-recovery after TURRET_ATTACK_DURATION
  const recoveredPose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 2.8,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: true,
      targetYaw: 0.4,
      currentYaw: 0.4,
      attackElapsed: TURRET_ATTACK_DURATION + 0.05,
      isUpgrading: false,
    },
    recoveredPose
  );

  assert.equal(recoveredPose.barrelRecoilX, 0);
  assert.equal(recoveredPose.muzzleFlashOpacity, 0);
  assert.ok(recoveredPose.jawSpread < peakPose.jawSpread - 0.25);
});

test('Turret progressive 5-stage construction assembles base, buttresses, tower, head, and barrel with weaving rings', () => {
  const pose = createTurretAnimPose();

  // Stage 1 (p = 0.12): foundation emerging, upper tiers still hidden, weaving rings visible
  evaluateTurretPose(
    {
      elapsedTime: 0.5,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.12,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.1 && pose.foundationScaleY < 1);
  assert.equal(pose.buttressScale, 0);
  assert.equal(pose.towerScaleY, 0);
  assert.equal(pose.headScale, 0);
  assert.equal(pose.barrelScale, 0);
  assert.ok(pose.constructRingOpacity > 0.25 && pose.groundRingOpacity > 0.25);

  // Stage 3 (p = 0.52): foundation & buttresses assembled, tower rising, head not yet materialized
  evaluateTurretPose(
    {
      elapsedTime: 2.3,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.52,
    },
    pose
  );
  assert.equal(pose.foundationScaleY, 1);
  assert.ok(pose.buttressScale > 0.95);
  assert.ok(pose.towerScaleY > 0.2 && pose.towerScaleY < 1.05);
  assert.equal(pose.headScale, 0);
  assert.ok(pose.ventGlowIntensity > 0.1);

  // Stage 5 (p = 0.92): head seated, barrel extending, readiness pincer flare active
  evaluateTurretPose(
    {
      elapsedTime: 4.1,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.92,
    },
    pose
  );
  assert.ok(pose.headScale > 0.95);
  assert.ok(pose.barrelScale > 0.5);
  assert.ok(pose.jawSpread > 0.25, 'Expected muzzle pincer readiness flare near construction completion');

  // Completed (isConstructing = false): all tiers at 1, rings hidden
  evaluateTurretPose(
    {
      elapsedTime: 5.0,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1.0,
    },
    pose
  );
  assert.equal(pose.foundationScaleY, 1);
  assert.equal(pose.buttressScale, 1);
  assert.equal(pose.towerScaleY, 1);
  assert.equal(pose.headScale, 1);
  assert.equal(pose.barrelScale, 1);
  assert.equal(pose.constructRingOpacity, 0);
  assert.equal(pose.groundRingOpacity, 0);
});

test('Upgrading turret shows calibration forge rings, head tuck, and heightened vent glow', () => {
  const normalPose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 3.0,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
    },
    normalPose
  );
  assert.equal(normalPose.upgradeRingOpacity, 0);
  assert.equal(normalPose.upgradeHeadTuckY, 0);

  const upPose = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 3.0,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: true,
    },
    upPose
  );
  assert.ok(upPose.upgradeRingOpacity > 0.35, 'Expected visible upgrade forge ring');
  assert.ok(upPose.upgradeHeadTuckY < -1.0, 'Expected hydraulic head tuck while upgrading');
  assert.ok(upPose.ventGlowIntensity > normalPose.ventGlowIntensity + 0.35, 'Expected heightened vent glow during upgrade');
});

test('Supported turret activates extra fortification aura only when Support Bastion is active, and flashes shield on absorb', () => {
  const activeSupported = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 2.2,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isSupported: true,
      isSupportActive: true,
      supportAbsorbElapsed: 0.16,
    },
    activeSupported
  );
  assert.ok(activeSupported.supportAuraOpacity > 0.3, 'Active supported turret must display fortification aura');
  assert.ok(activeSupported.supportVeinGlow > 0.8, 'Active supported turret must illuminate fortified veins');
  assert.ok(activeSupported.supportShieldFlashOpacity > 0.4, 'Shield deflect flash must appear when absorbing damage');

  const drySupported = createTurretAnimPose();
  evaluateTurretPose(
    {
      elapsedTime: 2.2,
      dt: 0.016,
      seedOffset: 0,
      hasTarget: false,
      targetYaw: 0,
      currentYaw: 0,
      attackElapsed: -1,
      isUpgrading: false,
      isSupported: true,
      isSupportActive: false,
      supportAbsorbElapsed: -1,
    },
    drySupported
  );
  assert.equal(drySupported.supportAuraOpacity, 0, 'Dry/inactive support must disable turret fortification aura');
  assert.equal(drySupported.supportVeinGlow, 0);
  assert.equal(drySupported.supportShieldFlashOpacity, 0);
});

