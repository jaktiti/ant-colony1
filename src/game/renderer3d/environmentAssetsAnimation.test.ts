import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMucusDiffuserAnimPose,
  evaluateMucusDiffuserPose,
  createTitanChamberAnimPose,
  evaluateTitanChamberPose,
  FOOD_RESOURCE_VARIANTS,
  normalizeFoodResourceStyle,
  selectRockVariant,
} from './environmentAssetsAnimation';
import {
  createBasaltBoulderGeometry,
  createSchistBoulderGeometry,
  createSchistVeinsGeometry,
  createNaturalBoulderGeometry,
} from './rockGeometries';

test('Mucus Diffuser animates 5-stage construction, active radial vapor jets, and dims when inactive', () => {
  const pose = createMucusDiffuserAnimPose();

  // Mid-construction stage
  evaluateMucusDiffuserPose(
    {
      elapsedTime: 1.5,
      seedOffset: 0.4,
      isActive: true,
      isConstructing: true,
      constructionProgress: 0.5,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.9, 'foundation built by 50%');
  assert.ok(pose.vatsScale > 0.8, 'mucus vats rising by 50%');
  assert.ok(pose.domeScaleY > 0.3 && pose.domeScaleY < 1.0, 'dome assembling mid-construction');
  assert.equal(pose.portalScale, 0, 'front gateway not yet popped at 50%');
  assert.ok(pose.constructRingOpacity > 0.2, 'construction ring visible');

  // Completed & active: vapor puffs & pulsating bulbs active
  evaluateMucusDiffuserPose(
    {
      elapsedTime: 2.3,
      seedOffset: 0.4,
      isActive: true,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.equal(pose.portalScale, 1);
  assert.ok(pose.mucusGlowIntensity > 0.65, 'active mucus diffuser glows brightly');
  assert.ok(
    pose.nozzlePuffOpacity[0] > 0.05 || pose.nozzlePuffOpacity[1] > 0.05,
    'active radial nozzles emit visible vapor puffs'
  );
  assert.ok(pose.auraRingOpacity >= 0, 'aura ring active');

  // Completed & inactive (out of upkeep food): vapor stops & glow dims
  evaluateMucusDiffuserPose(
    {
      elapsedTime: 2.3,
      seedOffset: 0.4,
      isActive: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.ok(pose.mucusGlowIntensity < 0.35, 'inactive mucus diffuser dims down');
  assert.equal(pose.nozzlePuffOpacity[0], 0);
  assert.equal(pose.nozzlePuffOpacity[1], 0);
  assert.equal(pose.crownSteamOpacity, 0);
});

test('Titan Fortress 2x2 animates 5-stage build, molten Titan incubation surge, and hatch flash', () => {
  const pose = createTitanChamberAnimPose();

  // Construction check
  evaluateTitanChamberPose(
    {
      elapsedTime: 1.0,
      seedOffset: 1.2,
      isProducingTitan: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: true,
      constructionProgress: 0.45,
    },
    pose
  );
  assert.ok(pose.foundationScaleY > 0.9, '2x2 foundation rises first');
  assert.ok(pose.bastionsScale > 0.7, '4 corner bastion towers rise in stage 2');
  assert.equal(pose.portalScale, 0, 'front ant-head gate awaits final stage');

  // Idle vs actively producing Titan
  evaluateTitanChamberPose(
    {
      elapsedTime: 4.0,
      seedOffset: 1.2,
      isProducingTitan: false,
      productionProgress: 0,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  const idleGlow = pose.furnaceGlowIntensity;
  assert.equal(pose.incubationOrbVisible, false);

  evaluateTitanChamberPose(
    {
      elapsedTime: 4.0,
      seedOffset: 1.2,
      isProducingTitan: true,
      productionProgress: 0.75,
      hatchElapsed: -1,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.equal(pose.incubationOrbVisible, true);
  assert.ok(pose.incubationOrbScale > 0.7, 'incubating Titan chrysalis grows toward hatch');
  assert.ok(pose.furnaceGlowIntensity > idleGlow + 0.3, 'furnace surges brightly during Titan incubation');

  // Hatch burst flash right after Titan spawns
  evaluateTitanChamberPose(
    {
      elapsedTime: 5.0,
      seedOffset: 1.2,
      isProducingTitan: false,
      productionProgress: 0,
      hatchElapsed: 0.12,
      isUpgrading: false,
      isConstructing: false,
      constructionProgress: 1,
    },
    pose
  );
  assert.ok(pose.hatchFlashOpacity > 0.5, 'molten hatch burst flashes when Titan emerges');
});

test('Food resource normalization covers all 6 botanical plants and rock variants distribute cleanly across 3 sculpted geometries', () => {
  assert.equal(FOOD_RESOURCE_VARIANTS.length, 6);
  for (const variant of FOOD_RESOURCE_VARIANTS) {
    assert.equal(normalizeFoodResourceStyle(variant), variant);
  }
  // Legacy styles map cleanly to distinct new botanical plants
  const mappedLegacy = new Set([
    normalizeFoodResourceStyle('sugar', 0),
    normalizeFoodResourceStyle('sugar', 1),
    normalizeFoodResourceStyle('aphid', 0),
    normalizeFoodResourceStyle('aphid', 1),
    normalizeFoodResourceStyle('seed', 0),
    normalizeFoodResourceStyle('seed', 1),
  ]);
  assert.equal(mappedLegacy.size, 6, 'all 6 food plant variants reachable from legacy styles');

  // Rock variant selector produces all 3 variants cleanly
  const seenRocks = new Set<number>();
  for (let col = 0; col < 10; col++) {
    for (let row = 0; row < 10; row++) {
      seenRocks.add(selectRockVariant(col, row));
    }
  }
  assert.deepEqual([...seenRocks].sort(), [0, 1, 2]);

  // All 3 sculpted boulder geometries + mineral veins are grounded at Y >= 0 with valid vertices
  const geos = [
    createBasaltBoulderGeometry(),
    createSchistBoulderGeometry(),
    createSchistVeinsGeometry(),
    createNaturalBoulderGeometry(),
  ];
  for (const g of geos) {
    assert.ok(g.attributes.position.count > 30, 'rock geometry has faceted polyhedron vertices');
    g.computeBoundingBox();
    assert.ok(g.boundingBox && g.boundingBox.min.y >= -0.001, 'rock geometry is grounded at Y >= 0');
    assert.ok(g.boundingBox && g.boundingBox.max.y > 10, 'rock geometry has proper 3D height');
    g.dispose();
  }
});
