import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSoldierChamberAnimPose,
  evaluateSoldierChamberPose,
} from './soldierChamberAnimation';

test('Soldier Barracks progressive 5-stage construction assembles base, drum, dome, ant-head portal, and horns', () => {
  const pose = createSoldierChamberAnimPose();

  evaluateSoldierChamberPose(
    {
      elapsedTime: 1.0,
      seedOffset: 0,
      isProducing: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.16,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.4, 'foundation should rise in stage 1');
  assert.ok(pose.portalScale <= 0.01, 'front ant-head portal should not appear yet');
  assert.equal(pose.eggVisible, false, 'egg must stay hidden during construction');

  evaluateSoldierChamberPose(
    {
      elapsedTime: 4.2,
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
  assert.equal(pose.domeScaleY, 1);
  assert.ok(pose.portalScale > 0.9, 'ant-head war portal should lock in by stage 4');
  assert.ok(pose.hornsScale > 0.1, 'crown horns should unfold in stage 5');
});

test('Soldier Barracks breathes and flexes mandibles continuously when idle, hiding the incubating egg', () => {
  const a = createSoldierChamberAnimPose();
  const b = createSoldierChamberAnimPose();

  evaluateSoldierChamberPose(
    {
      elapsedTime: 0.9,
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
  evaluateSoldierChamberPose(
    {
      elapsedTime: 2.7,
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

  assert.equal(a.eggVisible, false);
  assert.ok(a.domeHeaveY > 0.4, 'horned dome should heave up on inhale');
  assert.ok(b.domeHeaveY < -0.4, 'horned dome should settle down on exhale');
  assert.ok(Math.abs(a.mandibleSpread - b.mandibleSpread) > 0.01, 'front mandibles should animate at idle');
});

test('Soldier Barracks displays growing, wobbling incubating Soldier Egg beside the entrance during production and flashes on hatch', () => {
  const early = createSoldierChamberAnimPose();
  const late = createSoldierChamberAnimPose();
  const hatch = createSoldierChamberAnimPose();

  evaluateSoldierChamberPose(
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
  evaluateSoldierChamberPose(
    {
      elapsedTime: 2.0,
      seedOffset: 0,
      isProducing: true,
      productionProgress: 0.92,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    late
  );
  evaluateSoldierChamberPose(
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
  assert.equal(late.eggVisible, true);
  assert.ok(late.eggScaleXZ > early.eggScaleXZ + 0.3, 'incubating egg should grow substantially as production advances');
  assert.ok(late.eggGlowIntensity > early.eggGlowIntensity + 0.35, 'incubating egg glow should intensify near hatch');
  assert.ok(late.eggRingOpacity > 0.65, 'cradle incubation ring should glow brightly');
  assert.ok(hatch.hatchFlashOpacity > 0.4, 'hatching should fire a visible golden-crimson burst flash');
  assert.ok(hatch.mandibleSpread > 0.15, 'barracks mandibles should flare open on soldier hatch');
});
