import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HARVESTER_CONSTRUCTION_DURATION,
  HARVESTER_MUTATION_DURATION,
  createHarvesterAnimPose,
  evaluateHarvesterPose,
} from './harvesterAnimation';
import {
  createHarvestNestTexturePack,
  getClerestoryWindowArchCount,
} from './harvesterTextures';

test('Harvest Nest 5-second staged construction builds monotonically from foundation to crown chimney', () => {
  assert.equal(HARVESTER_CONSTRUCTION_DURATION, 5.0);
  const pose = createHarvesterAnimPose();

  // Stage 1 (t = 0.5s, p = 0.10): Foundation rising, upper tiers still tucked away
  evaluateHarvesterPose({ time: 0.5, phaseOffset: 0, isConstructing: true, constructionProgress: 0.1 }, pose);
  assert.ok(pose.foundationScaleY > 0.2, 'Foundation should emerge in stage 1');
  assert.ok(pose.podsAndGateScale < 0.01, 'Pods & gate should wait until stage 2');
  assert.ok(pose.domeScaleY < 0.01, 'Dome should wait until stage 4');
  assert.ok(pose.crownScale < 0.01, 'Crown chimney should wait until stage 5');
  assert.ok(pose.constructRingOpacity > 0.3, 'Bio-weaving construction ring should glow during construction');
  assert.equal(pose.variantBlend, 0, 'Specialization attachments must remain hidden while constructing');

  // Stage 2-3 (t = 2.5s, p = 0.50): Foundation done, pods & gate assembled, drum rising, crown still hidden
  evaluateHarvesterPose({ time: 2.5, phaseOffset: 0, isConstructing: true, constructionProgress: 0.5 }, pose);
  assert.ok(pose.foundationScaleY >= 0.98, 'Foundation should be completed by mid-build');
  assert.ok(pose.podsAndGateScale >= 0.95, 'Pods & mandible gate should be assembled by p = 0.5');
  assert.ok(pose.drumAndWindowsScaleY > 0.25, 'Clay drum & clerestory windows should be rising at p = 0.5');
  assert.ok(pose.crownScale < 0.01, 'Crown chimney should not appear before stage 5');

  // Stage 4-5 (t = 4.4s, p = 0.88): Dome locked in, crown chimney actively rising
  evaluateHarvesterPose({ time: 4.4, phaseOffset: 0, isConstructing: true, constructionProgress: 0.88 }, pose);
  assert.ok(pose.domeScaleY >= 0.95, 'Armored chitin dome should be locked in by p = 0.88');
  assert.ok(pose.crownScale > 0.4, 'Jagged crown chimney should be rising in stage 5');

  // Completed (p = 1.0, isConstructing = false): All tiers at idle scale, construction rings hidden
  evaluateHarvesterPose({ time: 5.2, phaseOffset: 0, isConstructing: false, constructionProgress: 1.0 }, pose);
  assert.equal(pose.constructRingOpacity, 0);
  assert.equal(pose.groundRingOpacity, 0);
  assert.equal(pose.foundationScaleY, 1);
  assert.equal(pose.podsAndGateScale, 1);
});

test('Completed Standard Harvest Nest performs subtle living idle breathing, staggered nectar pod pulse, and mandible flex', () => {
  const poseA = createHarvesterAnimPose();
  const poseB = createHarvesterAnimPose();

  evaluateHarvesterPose({ time: 1.0, phaseOffset: 0.4, isConstructing: false, constructionProgress: 1 }, poseA);
  evaluateHarvesterPose({ time: 2.35, phaseOffset: 0.4, isConstructing: false, constructionProgress: 1 }, poseB);

  // Subtle dome breathing & sway visibly changes over time while staying tasteful & restrained
  assert.notEqual(poseA.domeScaleY, poseB.domeScaleY, 'Dome should breathe gently over time');
  assert.ok(Math.abs(poseA.domeScaleY - 1) <= 0.08, 'Idle dome breathing should stay subtle');
  assert.notEqual(poseA.domeSwayZ, poseB.domeSwayZ, 'Dome should exhibit gentle organic sway');
  assert.notEqual(poseA.mandibleFlex, poseB.mandibleFlex, 'Front gateway mandibles should gently flex');

  // Staggered pod pulses are not all identical at the same instant
  const distinctPods = new Set(poseA.podPulse.map((v) => v.toFixed(4)));
  assert.ok(distinctPods.size >= 3, '4 amber nectar pods should pulse in a staggered organic wave');

  // No NaN values anywhere
  for (const val of [
    poseA.domeScaleXZ,
    poseA.domeScaleY,
    poseA.crownScale,
    poseA.windowGlow,
    poseA.podGlow,
    poseA.hearthGlow,
    ...poseA.podPulse,
  ]) {
    assert.ok(Number.isFinite(val), 'All pose outputs must be finite numbers');
  }
});

test('Passive Siphon variant pumps peristaltically, clamps mandibles around sealed cocoon, and pulses apex spore halo on 4s cycle', () => {
  const midCycle = createHarvesterAnimPose();
  const harvestPeak = createHarvesterAnimPose();

  evaluateHarvesterPose(
    {
      time: 2.0,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'passive_siphon',
      passiveCycleProgress: 0.45,
    },
    midCycle
  );
  evaluateHarvesterPose(
    {
      time: 2.0,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'passive_siphon',
      passiveCycleProgress: 0.03,
    },
    harvestPeak
  );

  assert.equal(midCycle.variantBlend, 1);
  assert.equal(midCycle.armorSiphonBlend, 1);
  assert.equal(midCycle.armorStealthBlend, 0);
  assert.ok(midCycle.mandibleFlex < -0.1, 'Siphon front mandibles should stay clamped around the bio-cocoon');
  assert.ok(midCycle.siphonConduitGlow > 0.3, 'Siphon conduits should glow continuously');
  assert.ok(midCycle.siphonSporePulse < 0.05, 'Apex spore halo should be calm mid-cycle');
  assert.ok(harvestPeak.siphonSporePulse > 0.75, 'Apex spore halo should pulse brightly at the 4s harvest tick');
  assert.ok(
    harvestPeak.hearthGlow > midCycle.hearthGlow + 0.4,
    'Hearth glow should surge sharply during the 4s harvest burst'
  );
  assert.ok(
    harvestPeak.siphonChimneyScaleY > midCycle.siphonChimneyScaleY + 0.05,
    'Bio-extractor siphon chimney should stretch/pump during the harvest surge'
  );
  assert.equal(midCycle.stealthShimmerOpacity, 0, 'Stealth shimmer must remain inactive in Siphon mode');
});

test('Stealth Worker variant adopts a lower crouched profile, sweeping cyan camouflage shimmer, dimming glow, and furtive peek-and-tuck mandibles', () => {
  const calmPose = createHarvesterAnimPose();
  const shimmerPose = createHarvesterAnimPose();
  const peekPose = createHarvesterAnimPose();

  // t = 0.8s -> shimmerCycle = 0.8/4.4 = 0.1818 (right at peak of shimmer wave [0..0.36])
  evaluateHarvesterPose(
    {
      time: 0.8,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'stealth_worker',
    },
    shimmerPose
  );

  // t = 3.0s -> shimmerCycle = 3.0/4.4 = 0.6818 (between shimmer waves)
  evaluateHarvesterPose(
    {
      time: 3.0,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'stealth_worker',
    },
    calmPose
  );

  // t = 0.95s -> peekCycle = 0.95/5.0 = 0.19 (right inside furtive peek window [0.15..0.24])
  evaluateHarvesterPose(
    {
      time: 0.95,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'stealth_worker',
    },
    peekPose
  );

  assert.equal(calmPose.armorStealthBlend, 1);
  assert.equal(calmPose.armorSiphonBlend, 0);
  assert.ok(calmPose.domeScaleY < 0.9, 'Stealth dome should adopt a sleeker, lower vertical profile');
  assert.ok(calmPose.domeOffsetY < -1.0, 'Stealth dome should crouch noticeably lower');
  assert.ok(calmPose.domeScaleXZ > 1.03, 'Stealth dome should widen subtly into a streamlined cowl');
  assert.ok(shimmerPose.stealthShimmerOpacity > 0.6, 'Periodic camouflage shimmer wave should sweep brightly');
  assert.equal(calmPose.stealthShimmerOpacity, 0, 'Camouflage shimmer should settle to 0 between waves');
  assert.ok(calmPose.stealthVeilOpacity > 0.25, 'Front tunnel shadow mist veil should remain visible');
  assert.ok(
    peekPose.mandibleFlex > calmPose.mandibleFlex + 0.08,
    'Mandibles should perform a distinct furtive peek-out flex'
  );
  assert.ok(peekPose.stealthHatchLift > 1.0, 'Stealth hatch cowl should subtly lift during a peek');
  assert.equal(calmPose.siphonSporePulse, 0, 'Siphon spore pulse must remain inactive in Stealth mode');
});

test('Specialization 1.1s mutation smoothly ramps variantBlend 0 -> 1 and flashes mutation energy ring', () => {
  assert.equal(HARVESTER_MUTATION_DURATION, 1.1);
  const startPose = createHarvesterAnimPose();
  const midPose = createHarvesterAnimPose();
  const endPose = createHarvesterAnimPose();

  evaluateHarvesterPose(
    {
      time: 10.0,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'passive_siphon',
      mutationProgress: 0.02,
    },
    startPose
  );
  evaluateHarvesterPose(
    {
      time: 10.3,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'passive_siphon',
      mutationProgress: 0.28,
    },
    midPose
  );
  evaluateHarvesterPose(
    {
      time: 11.2,
      phaseOffset: 0,
      isConstructing: false,
      constructionProgress: 1,
      variant: 'passive_siphon',
      mutationProgress: 1.0,
    },
    endPose
  );

  assert.equal(startPose.variantBlend, 0, 'Attachments should begin tucked at mutation start');
  assert.ok(midPose.variantBlend > 0.2 && midPose.variantBlend < 0.95, 'Attachments should grow smoothly mid-mutation');
  assert.ok(midPose.mutationFlash > 0.7, 'Mutation flash ring should peak early in the morph');
  assert.equal(endPose.variantBlend, 1, 'Attachments should lock at full scale after mutation');
  assert.equal(endPose.mutationFlash, 0, 'Mutation flash ring should fade out after mutation');
});

test('Harvest Nest texture pack is safe in headless Node and exports valid clerestory arch count', () => {
  assert.equal(createHarvestNestTexturePack(4), null);
  assert.equal(getClerestoryWindowArchCount(), 16);
});
