/**
 * Unit tests for Support Bastion & Viscous Armored Bio-Link kinematics (supportBastionAnimation.ts).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBioLinkAnimPose,
  createSupportBastionAnimPose,
  evaluateBioLinkPose,
  evaluateSupportBastionPose,
  SUPPORT_ABSORB_DURATION,
} from './supportBastionAnimation';

test('Support Bastion progressive 5-stage construction assembles drum, nozzles, dome, claws, and crystal', () => {
  const pose = createSupportBastionAnimPose();

  // Stage 1 (p = 0.12)
  evaluateSupportBastionPose(
    {
      elapsedTime: 0.6,
      seedOffset: 0,
      hasFuel: false,
      isUpgrading: false,
      absorbElapsed: -1,
      isConstructing: true,
      constructionProgress: 0.12,
    },
    pose
  );
  assert.ok(pose.baseDrumScaleY > 0.1 && pose.baseDrumScaleY < 1);
  assert.equal(pose.nozzlesScale, 0);
  assert.equal(pose.domeScaleY, 0);
  assert.equal(pose.clawsScale, 0);
  assert.equal(pose.crystalScale, 0);
  assert.ok(pose.constructRingOpacity > 0.2 && pose.groundRingOpacity > 0.2);

  // Stage 3 (p = 0.56): base & nozzles built, dome rising, crystal not yet spawned
  evaluateSupportBastionPose(
    {
      elapsedTime: 2.4,
      seedOffset: 0,
      hasFuel: false,
      isUpgrading: false,
      absorbElapsed: -1,
      isConstructing: true,
      constructionProgress: 0.56,
    },
    pose
  );
  assert.equal(pose.baseDrumScaleY, 1);
  assert.ok(pose.nozzlesScale > 0.95);
  assert.ok(pose.domeScaleY > 0.2 && pose.domeScaleY < 1.05);
  assert.equal(pose.crystalScale, 0);

  // Completed
  evaluateSupportBastionPose(
    {
      elapsedTime: 5.0,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: false,
      absorbElapsed: -1,
      isConstructing: false,
      constructionProgress: 1.0,
    },
    pose
  );
  assert.equal(pose.baseDrumScaleY, 1);
  assert.equal(pose.nozzlesScale, 1);
  assert.equal(pose.domeScaleY, 1);
  assert.equal(pose.clawsScale, 1);
  assert.equal(pose.crystalScale, 1);
  assert.equal(pose.constructRingOpacity, 0);
});

test('Support Bastion active vs dry (terne) fuel states clearly modulate crystal, grille, and resin glow', () => {
  const activePose = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 3.0,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: false,
      absorbElapsed: -1,
    },
    activePose
  );

  const dryPose = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 3.0,
      seedOffset: 0,
      hasFuel: false,
      isUpgrading: false,
      absorbElapsed: -1,
    },
    dryPose
  );

  assert.equal(activePose.activeFactor, 1);
  assert.equal(dryPose.activeFactor, 0);
  assert.ok(activePose.crystalGlowIntensity > dryPose.crystalGlowIntensity + 0.9);
  assert.ok(activePose.grilleGlowIntensity > dryPose.grilleGlowIntensity + 0.8);
  assert.ok(activePose.resinGlowIntensity > dryPose.resinGlowIntensity + 0.5);
});

test('Support Bastion damage-absorption (soutien) and upgrading animations fire distinctly', () => {
  const idlePose = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 2.0,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: false,
      absorbElapsed: -1,
    },
    idlePose
  );
  assert.equal(idlePose.absorbWaveOpacity, 0);
  assert.equal(idlePose.upgradeRingOpacity, 0);

  // Damage absorption pulse
  const absorbPose = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 2.15,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: false,
      absorbElapsed: 0.14,
    },
    absorbPose
  );
  assert.ok(absorbPose.absorbIntensity > 0.7, 'Expected strong absorb intensity');
  assert.ok(absorbPose.absorbWaveOpacity > 0.35, 'Expected visible expanding shield wave');
  assert.ok(absorbPose.crystalOffsetY > idlePose.crystalOffsetY + 2.0, 'Expected apex crystal upward surge');
  assert.ok(absorbPose.crystalGlowIntensity > idlePose.crystalGlowIntensity + 1.2);

  // Post-absorption recovery
  const afterAbsorb = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 3.5,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: false,
      absorbElapsed: SUPPORT_ABSORB_DURATION + 0.1,
    },
    afterAbsorb
  );
  assert.equal(afterAbsorb.absorbWaveOpacity, 0);
  assert.equal(afterAbsorb.absorbIntensity, 0);

  // Upgrading state
  const upgradePose = createSupportBastionAnimPose();
  evaluateSupportBastionPose(
    {
      elapsedTime: 2.4,
      seedOffset: 0,
      hasFuel: true,
      isUpgrading: true,
      absorbElapsed: -1,
    },
    upgradePose
  );
  assert.ok(upgradePose.upgradeRingOpacity > 0.35, 'Expected visible orbiting forge upgrade ring');
  assert.ok(upgradePose.crystalOffsetY > idlePose.crystalOffsetY + 0.8, 'Expected levitating apex crystal during upgrade');
});

test('Viscous Bio-Link animates traveling flow and absorb surge when active, and turns dull/frozen when inactive', () => {
  const activeA = createBioLinkAnimPose();
  const activeB = createBioLinkAnimPose();
  evaluateBioLinkPose({ elapsedTime: 1.0, seedOffset: 0, isActive: true, absorbElapsed: -1 }, activeA);
  evaluateBioLinkPose({ elapsedTime: 1.4, seedOffset: 0, isActive: true, absorbElapsed: -1 }, activeB);

  assert.equal(activeA.activeFactor, 1);
  assert.ok(activeA.pulseBeadOpacity > 0.5, 'Active link must show traveling flow orbs');
  assert.notEqual(activeA.flowPhase, activeB.flowPhase, 'Active link flowPhase must advance over time');
  assert.equal(activeA.surgeOpacity, 0);

  // Active link during damage absorb surge
  const surgePose = createBioLinkAnimPose();
  evaluateBioLinkPose({ elapsedTime: 1.5, seedOffset: 0, isActive: true, absorbElapsed: 0.2 }, surgePose);
  assert.ok(surgePose.surgeOpacity > 0.5, 'Absorb surge orb must light up along active link');
  assert.ok(surgePose.surgeProgress > 0.1 && surgePose.surgeProgress < 0.95);

  // Inactive / dry ("terne") link
  const dryA = createBioLinkAnimPose();
  const dryB = createBioLinkAnimPose();
  evaluateBioLinkPose({ elapsedTime: 1.0, seedOffset: 0, isActive: false, absorbElapsed: 0.2 }, dryA);
  evaluateBioLinkPose({ elapsedTime: 2.5, seedOffset: 0, isActive: false, absorbElapsed: 0.2 }, dryB);

  assert.equal(dryA.activeFactor, 0);
  assert.equal(dryA.pulseBeadOpacity, 0, 'Inactive link must hide flow animation');
  assert.equal(dryA.flowPhase, 0);
  assert.equal(dryB.flowPhase, 0);
  assert.equal(dryA.surgeOpacity, 0);
  assert.ok(dryA.resinGlowIntensity < 0.1, 'Inactive link resin must be dull/terne');
});
