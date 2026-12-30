import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSoldierAnimPose,
  evaluateSoldierPose,
  createTitanAnimPose,
  evaluateTitanPose,
  createSpitterAnimPose,
  evaluateSpitterPose,
  SPITTER_IDLE_CYCLE_SECONDS,
} from './combatUnitAnimation';
import {
  HEAVY_SPITTER_MORPH_COST,
  calculateSpitterStats,
  canMorphSpitterToHeavy,
} from '../rules';
import type { UpgradesState } from '../types';

test('Soldier attack animation executes distinct alternating claw slashes with forward lunge and slash arc VFX', () => {
  const leftSlash = createSoldierAnimPose();
  const rightSlash = createSoldierAnimPose();
  const crossSlash = createSoldierAnimPose();

  evaluateSoldierPose(
    { elapsedTime: 2, seedOffset: 0, walkPhase: 0, moveWeight: 0, strikeProgress: 0.45, strikeVariant: 0 },
    leftSlash
  );
  evaluateSoldierPose(
    { elapsedTime: 2, seedOffset: 0, walkPhase: 0, moveWeight: 0, strikeProgress: 0.45, strikeVariant: 1 },
    rightSlash
  );
  evaluateSoldierPose(
    { elapsedTime: 2, seedOffset: 0, walkPhase: 0, moveWeight: 0, strikeProgress: 0.45, strikeVariant: 2 },
    crossSlash
  );

  assert.ok(leftSlash.bodyLungeX > 4.0, 'soldier should lunge forward on strike');
  assert.ok(leftSlash.torsoYawY > 0.25 && rightSlash.torsoYawY < -0.25, 'left and right slashes should twist in opposite directions');
  assert.ok(crossSlash.bodyLungeX > leftSlash.bodyLungeX, 'double cross-slash should lunge further forward');
  assert.ok(crossSlash.slashOpacity > 0.7, 'soldier strike should trigger visible slash arc VFX');
});

test('Titan attack animation rears back then slams down with seismic ground shockwave distinct from Soldier', () => {
  const windup = createTitanAnimPose();
  const slam = createTitanAnimPose();

  evaluateTitanPose(
    { elapsedTime: 3, seedOffset: 0, walkPhase: 0, moveWeight: 0, strikeProgress: 0.38, strikeVariant: 0 },
    windup
  );
  evaluateTitanPose(
    { elapsedTime: 3, seedOffset: 0, walkPhase: 0, moveWeight: 0, strikeProgress: 0.62, strikeVariant: 0 },
    slam
  );

  assert.ok(windup.bodyLiftY > 4.0 && windup.leftArmRaiseZ > 1.0, 'titan should rear high overhead on windup');
  assert.ok(slam.bodyLungeX > 6.0 && slam.torsoPitchZ < -0.3, 'titan should slam forward and downward');
  assert.ok(slam.shockwaveOpacity > 0.5, 'titan ground slam should emit seismic shockwave ring');
});

test('Base Spitter (Form 1) exhibits visible backward recoil when firing and cycles across 4 distinct idle animations', () => {
  const recoil = createSpitterAnimPose();
  evaluateSpitterPose(
    {
      elapsedTime: 1.0,
      seedOffset: 0,
      form: 'base',
      walkPhase: 0,
      moveWeight: 0,
      fireProgress: 0.2,
      isMorphing: false,
      morphProgress: 0,
      morphHatchElapsed: -1,
    },
    recoil
  );

  assert.equal(recoil.showHeavyCannon, false);
  assert.ok(recoil.recoilOffsetX < -6.0, 'base spitter must kick backward on recoil when firing');
  assert.ok(recoil.gasterScaleXZ < 0.9, 'base spitter gaster should squeeze forward during spit');
  assert.ok(recoil.muzzleFlashOpacity > 0.5, 'spit launch should trigger acid muzzle flash');

  // Verify all 4 distinct idle animation variants occur across 4 cycles
  const seenVariants = new Set<number>();
  const poses = [];
  for (let i = 0; i < 4; i++) {
    const p = createSpitterAnimPose();
    evaluateSpitterPose(
      {
        elapsedTime: i * SPITTER_IDLE_CYCLE_SECONDS + SPITTER_IDLE_CYCLE_SECONDS * 0.35,
        seedOffset: 0,
        form: 'base',
        walkPhase: 0,
        moveWeight: 0,
        fireProgress: -1,
        isMorphing: false,
        morphProgress: 0,
        morphHatchElapsed: -1,
      },
      p
    );
    seenVariants.add(p.idleVariant);
    poses.push(p);
  }
  assert.equal(seenVariants.size, 4, 'spitter must cycle through 4 distinct idle animations');
  assert.ok(Math.abs(poses[1].headYawY) > 0.15, 'idle variant 1 should scan head left/right');
  assert.ok(poses[2].mandibleOpen > 0.25, 'idle variant 2 should open mandibles during venom gulp');
});

test('Heavy Artillery Spitter (Form 2) morphs inside glowing Egg Cocoon and fires dorsal mortar with piston recoil', () => {
  const morphEarly = createSpitterAnimPose();
  const morphLate = createSpitterAnimPose();
  const heavyFire = createSpitterAnimPose();

  evaluateSpitterPose(
    {
      elapsedTime: 4.0,
      seedOffset: 0,
      form: 'base',
      walkPhase: 0,
      moveWeight: 0,
      fireProgress: -1,
      isMorphing: true,
      morphProgress: 0.2,
      morphHatchElapsed: -1,
    },
    morphEarly
  );
  evaluateSpitterPose(
    {
      elapsedTime: 4.0,
      seedOffset: 0,
      form: 'base',
      walkPhase: 0,
      moveWeight: 0,
      fireProgress: -1,
      isMorphing: true,
      morphProgress: 0.9,
      morphHatchElapsed: -1,
    },
    morphLate
  );
  evaluateSpitterPose(
    {
      elapsedTime: 5.0,
      seedOffset: 0,
      form: 'heavy',
      walkPhase: 0,
      moveWeight: 0,
      fireProgress: 0.2,
      isMorphing: false,
      morphProgress: 0,
      morphHatchElapsed: -1,
    },
    heavyFire
  );

  assert.equal(morphEarly.cocoonVisible, true, 'morphing spitter should be encased in an egg cocoon');
  assert.ok(morphLate.cocoonScaleXZ > morphEarly.cocoonScaleXZ + 0.2, 'mutation egg cocoon should grow as morph advances');
  assert.equal(heavyFire.showHeavyCannon, true, 'heavy spitter should display dorsal mortar cannon');
  assert.ok(heavyFire.cannonRecoilX < -6.0, 'heavy dorsal mortar cannon should kick backward on fire');
  assert.ok(heavyFire.legBraceDrop > 1.5, 'heavy spitter should brace chassis down when firing mortar');
});

test('Spitter morph rules validate cost, prevent double morphing, and scale Heavy Artillery stats', () => {
  const upgrades: UpgradesState = {
    meleeDamageLevel: 0,
    globalArmorLevel: 0,
    unitRegenLevel: 0,
    queenEnergyRegenLevel: 0,
    soldierSpeedLevel: 0,
    spitterDamageLevel: 0,
    titanHpLevel: 0,
  };
  const baseStats = calculateSpitterStats('base', upgrades);
  const heavyStats = calculateSpitterStats('heavy', upgrades);

  assert.ok(heavyStats.maxHp > baseStats.maxHp + 50, 'heavy spitter should have substantially higher HP');
  assert.ok(heavyStats.damage > baseStats.damage, 'heavy spitter should deal higher artillery damage');
  assert.ok(heavyStats.range > baseStats.range + 50, 'heavy spitter should have longer artillery range');

  assert.equal(
    canMorphSpitterToHeavy({ caste: 'spitter', hp: 75, spitterForm: 'base', isMorphing: false }, HEAVY_SPITTER_MORPH_COST).canMorph,
    true
  );
  assert.equal(
    canMorphSpitterToHeavy({ caste: 'spitter', hp: 75, spitterForm: 'base', isMorphing: false }, HEAVY_SPITTER_MORPH_COST - 1).canMorph,
    false
  );
  assert.equal(
    canMorphSpitterToHeavy({ caste: 'spitter', hp: 150, spitterForm: 'heavy', isMorphing: false }, 500).canMorph,
    false
  );
  assert.equal(
    canMorphSpitterToHeavy({ caste: 'soldier', hp: 90 }, 500).canMorph,
    false
  );
});
