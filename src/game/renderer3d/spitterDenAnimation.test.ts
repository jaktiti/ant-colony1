import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSpitterDenAnimPose,
  evaluateSpitterDenPose,
} from './spitterDenAnimation';

test('Spitter Hatchery 2x1 progressive 5-stage construction assembles base, body, acid vats, dome, and front jaws', () => {
  const pose = createSpitterDenAnimPose();

  evaluateSpitterDenPose(
    {
      elapsedTime: 1.0,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.15,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.3, 'foundation should rise in stage 1');
  assert.ok(pose.portalAndHornsScale <= 0.01, 'front ant-head portal should not appear yet');
  assert.equal(pose.eggVisible, false);

  evaluateSpitterDenPose(
    {
      elapsedTime: 4.0,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.85,
    },
    pose
  );
  assert.equal(pose.vatsScale, 1);
  assert.ok(pose.domeScaleY > 0.9, 'horned dome should lock in by stage 4');
  assert.ok(pose.portalAndHornsScale > 0.2, 'portal & horns should emerge in stage 5');
});

test('Spitter Hatchery 2x1 breathes across dome, elongated back, bubbling vats, and toxic chimney steam', () => {
  const a = createSpitterDenAnimPose();
  const b = createSpitterDenAnimPose();

  evaluateSpitterDenPose(
    {
      elapsedTime: 0.95,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    a
  );
  evaluateSpitterDenPose(
    {
      elapsedTime: 2.85,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    b
  );

  assert.ok(a.domeHeaveY > 0.4 && b.domeHeaveY < -0.4, 'spitter hatchery dome should heave with breathing cycle');
  assert.ok(Math.abs(a.vatPulse[0] - b.vatPulse[0]) > 0.08, 'toxic acid vats should pulse');
  assert.ok(a.steamOpacity[0] > 0.05 || a.steamOpacity[1] > 0.05, 'apex chimney should emit rising toxic steam');
});

test('Spitter Hatchery 2x1 shows growing incubating Acid Spitter Egg during production and flashes on hatch', () => {
  const early = createSpitterDenAnimPose();
  const late = createSpitterDenAnimPose();
  const hatch = createSpitterDenAnimPose();

  evaluateSpitterDenPose(
    {
      elapsedTime: 2.0,
      seedOffset: 0,
      isProducing: true,
      productionProgress: 0.1,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    early
  );
  evaluateSpitterDenPose(
    {
      elapsedTime: 2.0,
      seedOffset: 0,
      isProducing: true,
      productionProgress: 0.9,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    late
  );
  evaluateSpitterDenPose(
    {
      elapsedTime: 2.0,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: 0.25,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    hatch
  );

  assert.equal(early.eggVisible, true);
  assert.ok(late.eggScaleXZ > early.eggScaleXZ + 0.3, 'incubating spitter egg should grow during respawn');
  assert.ok(hatch.hatchFlashOpacity > 0.4, 'hatching should fire a bright toxic flash');
});
