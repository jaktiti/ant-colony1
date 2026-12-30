import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createClassicQueenTexturePack,
  gasterUvToDirection,
  getGasterBiolumSpots,
  getGasterTergiteSeams,
} from './queenTextures';

test('gasterUvToDirection maps dorsal ridge, ventral belly, and left/right flanks accurately', () => {
  const rightFlank = gasterUvToDirection(0.0, 0.5);
  assert.ok(Math.abs(rightFlank.dorsalY) < 1e-6);
  assert.ok(rightFlank.lateralZ > 0.99);

  const dorsalTop = gasterUvToDirection(0.25, 0.5);
  assert.ok(dorsalTop.dorsalY > 0.99, 'u=0.25 must map to top dorsal ridge (+Y)');
  assert.ok(Math.abs(dorsalTop.lateralZ) < 1e-6);

  const leftFlank = gasterUvToDirection(0.5, 0.5);
  assert.ok(Math.abs(leftFlank.dorsalY) < 1e-6);
  assert.ok(leftFlank.lateralZ < -0.99);

  const ventralBelly = gasterUvToDirection(0.75, 0.5);
  assert.ok(ventralBelly.dorsalY < -0.99, 'u=0.75 must map to ventral belly (-Y)');
  assert.ok(Math.abs(ventralBelly.lateralZ) < 1e-6);
});

test('getGasterBiolumSpots places symmetric glowing amber orbs strictly on lower-lateral flanks', () => {
  const spots = getGasterBiolumSpots();
  assert.ok(spots.length >= 10, 'Expected rich clusters of bioluminescent spots on both flanks');

  let leftCount = 0;
  let rightCount = 0;
  for (const spot of spots) {
    const dir = gasterUvToDirection(spot.u, 1 - spot.canvasY);
    assert.ok(dir.dorsalY < 0, `Bioluminescent spot at u=${spot.u} should sit on lower flank, got dorsalY=${dir.dorsalY}`);
    assert.ok(Math.abs(dir.lateralZ) > 0.35, `Bioluminescent spot at u=${spot.u} should sit visibly on lateral flank`);
    if (dir.lateralZ < 0) leftCount++;
    else rightCount++;
  }
  assert.equal(leftCount, rightCount, 'Left and right flanks must be symmetrically paired');
});

test('getGasterTergiteSeams returns strictly increasing normalized plate seams within (0, 1)', () => {
  const seams = getGasterTergiteSeams();
  assert.equal(seams.length, 6);
  for (let i = 0; i < seams.length; i++) {
    assert.ok(seams[i] > 0 && seams[i] < 1);
    if (i > 0) {
      assert.ok(seams[i] > seams[i - 1], 'Tergite seams must be strictly increasing');
    }
  }
});

test('createClassicQueenTexturePack returns null safely in headless Node environment', () => {
  assert.equal(createClassicQueenTexturePack(4), null);
});
