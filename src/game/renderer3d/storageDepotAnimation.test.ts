import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStorageDepotAnimPose,
  evaluateStorageDepotPose,
} from './storageDepotAnimation';

test('Storage Depot progressive 5-stage construction builds foundation, silos, nectar sacs, crown, and crane in order', () => {
  const pose = createStorageDepotAnimPose();

  evaluateStorageDepotPose(
    {
      elapsedTime: 1,
      seedOffset: 0,
      fillRatio: 0.5,
      isUpkeepPaused: false,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.14,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.3, 'foundation should rise in stage 1');
  assert.ok(pose.sacsScale <= 0.01, 'nectar sacs should not appear yet');
  assert.ok(pose.craneScale <= 0.01, 'pulley crane should not appear yet');
  assert.ok(pose.constructRingOpacity > 0.2, 'construction ring should glow');

  evaluateStorageDepotPose(
    {
      elapsedTime: 3,
      seedOffset: 0,
      fillRatio: 0.5,
      isUpkeepPaused: false,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.65,
    },
    pose
  );
  assert.equal(pose.foundationScaleY, 1);
  assert.equal(pose.silosScaleY, 1);
  assert.ok(pose.sacsScale > 0.7, 'honeycomb nectar sacs should inflate in stage 3');
  assert.ok(pose.crownScaleY > 0.05, 'spiked crown should begin descending in stage 4');

  evaluateStorageDepotPose(
    {
      elapsedTime: 6,
      seedOffset: 0,
      fillRatio: 0.5,
      isUpkeepPaused: false,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.equal(pose.craneScale, 1);
  assert.equal(pose.constructRingOpacity, 0);
});

test('Storage Depot exhibits rhythmic organic breathing across nectar sacs, crown heave, and swaying pulley bucket', () => {
  const inhale = createStorageDepotAnimPose();
  const exhale = createStorageDepotAnimPose();

  // Period ~ 2*PI / 1.55 ~ 4.05s -> t=1.0 (near peak inhale) vs t=3.03 (near peak exhale)
  evaluateStorageDepotPose(
    {
      elapsedTime: 1.0,
      seedOffset: 0,
      fillRatio: 0.8,
      isUpkeepPaused: false,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    inhale
  );
  evaluateStorageDepotPose(
    {
      elapsedTime: 3.03,
      seedOffset: 0,
      fillRatio: 0.8,
      isUpkeepPaused: false,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    exhale
  );

  assert.ok(inhale.sacBreathXZ[0] > 1.04, 'front honeycomb sac should expand on inhale');
  assert.ok(exhale.sacBreathXZ[0] < 0.96, 'front honeycomb sac should contract on exhale');
  assert.ok(inhale.crownHeaveY > 0.6, 'spiked crown should heave upward on inhale');
  assert.ok(exhale.crownHeaveY < -0.6, 'spiked crown should settle downward on exhale');
  assert.ok(
    Math.abs(inhale.bucketSwingX - exhale.bucketSwingX) > 0.05 ||
      Math.abs(inhale.bucketBobY - exhale.bucketBobY) > 0.4,
    'hanging pulley bucket should sway/bob with breathing cycle'
  );
});

test('Storage Depot dims nectar glow when upkeep paused and displays forge rings when upgrading', () => {
  const paused = createStorageDepotAnimPose();
  const upgrading = createStorageDepotAnimPose();

  evaluateStorageDepotPose(
    {
      elapsedTime: 4.0,
      seedOffset: 0,
      fillRatio: 0.9,
      isUpkeepPaused: true,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    paused
  );
  evaluateStorageDepotPose(
    {
      elapsedTime: 4.0,
      seedOffset: 0,
      fillRatio: 0.9,
      isUpkeepPaused: false,
      isUpgrading: true,
      isConstructing: false,
      constructionProgress: 1,
    },
    upgrading
  );

  assert.ok(paused.nectarGlowIntensity < 0.45, 'paused upkeep should visibly dim nectar glow');
  assert.ok(upgrading.nectarGlowIntensity > 0.95, 'active upgrading depot should glow warmly');
  assert.ok(upgrading.upgradeRingOpacity > 0.5, 'upgrading depot should display forge rings');
  assert.equal(paused.upgradeRingOpacity, 0);
});
