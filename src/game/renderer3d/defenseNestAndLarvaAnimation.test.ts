import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFENSE_NEST_CONSTRUCTION_DURATION,
  createDefenseNestAnimPose,
  evaluateDefenseNestPose,
  createExplosiveLarvaAnimPose,
  evaluateExplosiveLarvaPose,
} from './defenseNestAndLarvaAnimation';

test('Defense Nest animates 5-stage progressive build, larva spawn flare, slow aura, and upgrades', () => {
  assert.equal(DEFENSE_NEST_CONSTRUCTION_DURATION, 4.5);

  const pose = createDefenseNestAnimPose();

  // Early construction (~12%): plinth rising, upper drum/dome/portal not yet assembled
  evaluateDefenseNestPose(
    {
      elapsedTime: 1.0,
      seedOffset: 0.4,
      guardCount: 0,
      maxGuards: 2,
      spawnProgress: 0,
      hatchElapsed: -1,
      hasSlowUpgrade: false,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.12,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.3 && pose.foundationScaleY < 1);
  assert.equal(pose.vatsScale, 0);
  assert.equal(pose.domeScaleY, 0);
  assert.equal(pose.portalScale, 0);
  assert.ok(pose.constructRingOpacity > 0.1);

  // Mid construction (~64%): plinth + vats + drum built, dome rising, portal still hidden
  evaluateDefenseNestPose(
    {
      elapsedTime: 2.8,
      seedOffset: 0.4,
      guardCount: 0,
      maxGuards: 2,
      spawnProgress: 0,
      hatchElapsed: -1,
      hasSlowUpgrade: false,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.64,
    },
    pose
  );
  assert.equal(pose.vatsScale, 1);
  assert.ok(pose.drumScaleY > 0.8);
  assert.ok(pose.domeScaleY > 0.2);
  assert.equal(pose.portalScale, 0);

  // Complete nest right on Larva hatch with Slow Upgrade & Active Upgrade research
  evaluateDefenseNestPose(
    {
      elapsedTime: 10.0,
      seedOffset: 0.4,
      guardCount: 1,
      maxGuards: 3,
      spawnProgress: 0.8,
      hatchElapsed: 0.12,
      hasSlowUpgrade: true,
      isUpgrading: true,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.equal(pose.portalScale, 1);
  assert.ok(pose.hatchFlashOpacity > 0.4, 'Larva hatch must flare bright golden flash');
  assert.ok(pose.mandibleSpread > 0.25, 'Front gateway mandibles must spread on hatch');
  assert.ok(pose.slowAuraOpacity > 0.15, 'Slow upgrade must activate pulsing XZ aura');
  assert.ok(pose.upgradeRingOpacity > 0.3, 'Upgrading must activate calibration ring');
  assert.ok(pose.amberGlowIntensity > 1.5, 'Golden egg bays must brighten during spawn/hatch');
});

test('Explosive Larva (temp_guard) swells and erupts with volatile golden burst on attack and wobbles while scuttling', () => {
  const pose = createExplosiveLarvaAnimPose();

  // Idle volatile pulsing
  evaluateExplosiveLarvaPose(
    {
      elapsedTime: 2.0,
      seedOffset: 1.2,
      isMoving: false,
      isAttacking: false,
      attackElapsed: -1,
      legPhase: 0,
    },
    pose
  );
  assert.equal(pose.burstOpacity, 0);
  assert.ok(pose.sacGlowIntensity > 0.8);

  // Scuttling movement: body rolls and sac jiggles
  evaluateExplosiveLarvaPose(
    {
      elapsedTime: 3.0,
      seedOffset: 1.2,
      isMoving: true,
      isAttacking: false,
      attackElapsed: -1,
      legPhase: 1.4,
    },
    pose
  );
  assert.ok(pose.bodyOffsetY > 0.5, 'Scuttling larva should bounce energetically');
  assert.ok(Math.abs(pose.bodyRollX) > 0.05, 'Heavy sac scuttle should rock side-to-side');

  // Attack wind-up swell (p ~ 0.25 -> attackElapsed = 0.12)
  evaluateExplosiveLarvaPose(
    {
      elapsedTime: 4.0,
      seedOffset: 1.2,
      isMoving: false,
      isAttacking: true,
      attackElapsed: 0.12,
      legPhase: 0,
    },
    pose
  );
  assert.ok(pose.sacScaleZ > 1.15, 'Acid sac must swell wide during attack wind-up');
  assert.ok(pose.sacGlowIntensity > 1.8, 'Acid sac must flare bright during wind-up');
  assert.equal(pose.burstOpacity, 0);

  // Attack eruptive splash slam (attackElapsed = 0.24)
  evaluateExplosiveLarvaPose(
    {
      elapsedTime: 4.12,
      seedOffset: 1.2,
      isMoving: false,
      isAttacking: true,
      attackElapsed: 0.24,
      legPhase: 0,
    },
    pose
  );
  assert.ok(pose.bodyOffsetX > 2.0, 'Larva must lunge forward on strike');
  assert.ok(pose.burstOpacity > 0.3, 'Volatile golden burst cloud must appear on strike');
  assert.ok(pose.burstRingOpacity > 0.3, 'Volatile golden splash ring must expand on strike');
});
