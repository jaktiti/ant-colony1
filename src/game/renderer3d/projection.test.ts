import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyRtsCameraTransform,
  CAMERA_PRESET_PITCH,
  DEFAULT_RTS_FOV,
  projectWorldToScreen,
  raycastScreenToGround,
  simAngleToThreeYaw,
} from './cameraMath';
import { ColonyModelLibrary } from './models';
import { AntCaste, BuildingType, EnemyType } from '../types';

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) count++;
  });
  return count;
}

test('3D RTS camera raycastScreenToGround <-> projectWorldToScreen round-trip is exact', () => {
  const camera = new THREE.PerspectiveCamera(DEFAULT_RTS_FOV, 1440 / 900, 10, 9000);
  const viewWidth = 1440;
  const viewHeight = 900;

  for (const preset of ['tactical', 'cinematic'] as const) {
    for (const zoom of [0.65, 1.0, 1.8]) {
      applyRtsCameraTransform(camera, {
        cameraX: 520,
        cameraY: 380,
        cameraZoom: zoom,
        viewWidth,
        viewHeight,
        pitchDeg: CAMERA_PRESET_PITCH[preset],
      });

      const testScreenPoints = [
        { sx: 720, sy: 450 },
        { sx: 300, sy: 240 },
        { sx: 1120, sy: 690 },
      ];

      for (const pt of testScreenPoints) {
        const ground = raycastScreenToGround(pt.sx, pt.sy, viewWidth, viewHeight, camera);
        const projected = projectWorldToScreen(ground.x, ground.y, 0, viewWidth, viewHeight, camera);
        assert.equal(projected.visible, true);
        assert.ok(
          Math.abs(projected.x - pt.sx) < 0.25,
          `X mismatch for ${preset}@${zoom}: got ${projected.x}, expected ${pt.sx}`
        );
        assert.ok(
          Math.abs(projected.y - pt.sy) < 0.25,
          `Y mismatch for ${preset}@${zoom}: got ${projected.y}, expected ${pt.sy}`
        );
      }
    }
  }
});

test('simAngleToThreeYaw aligns +X local model forward vector with simulation heading (cos a, sin a)', () => {
  const angles = [0, Math.PI / 4, Math.PI / 2, Math.PI, -Math.PI / 2];
  for (const a of angles) {
    const yaw = simAngleToThreeYaw(a);
    const forward = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    assert.ok(Math.abs(forward.x - Math.cos(a)) < 1e-6);
    assert.ok(Math.abs(forward.z - Math.sin(a)) < 1e-6);
  }
});

test('all procedural 3D ant, enemy, building, and resource models are composite multi-part grounded groups', () => {
  const lib = new ColonyModelLibrary();

  const castes: AntCaste[] = ['worker', 'soldier', 'spitter', 'titan', 'queen', 'temp_guard'];
  for (const caste of castes) {
    const rig = lib.createAntRig(caste, caste === 'queen' || caste === 'titan' ? 'fire' : 'standard', 'red', false, false);
    const meshCount = countMeshes(rig.root);
    assert.ok(meshCount >= 10, `Ant caste ${caste} should have >=10 parts, got ${meshCount}`);
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    rig.root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return;
        cur = cur.parent;
      }
      box.expandByObject(obj);
    });
    assert.ok(box.min.y >= -4.5, `Ant caste ${caste} must sit grounded near Y=0, minY=${box.min.y}`);
  }

  const enemies: EnemyType[] = [
    'termite',
    'spider',
    'centipede',
    'spitter_bug',
    'beetle_boss',
    'mantis_boss',
    'termite_queen',
  ];
  for (const enemyType of enemies) {
    const rig = lib.createEnemyRig(enemyType, false);
    const meshCount = countMeshes(rig.root);
    assert.ok(meshCount >= 8, `Enemy ${enemyType} should have >=8 parts, got ${meshCount}`);
  }

  const buildings: Array<[BuildingType, number, number]> = [
    ['harvester', 1, 1],
    ['mucus_spreader', 1, 1],
    ['defense_nest', 1, 1],
    ['turret', 1, 1],
    ['soldier_chamber', 1, 1],
    ['spitter_den', 2, 1],
    ['titan_chamber', 2, 2],
    ['storage_depot', 1, 1],
    ['support_bastion', 1, 1],
  ];
  for (const [bType, tw, th] of buildings) {
    const rig = lib.createBuildingRig(bType, tw, th, 'red', 'standard', false);
    const meshCount = countMeshes(rig.root);
    assert.ok(meshCount >= 5, `Building ${bType} should have >=5 parts, got ${meshCount}`);
    if (bType === 'turret') {
      assert.ok(rig.turretHead, 'Turret must expose an articulated rotating turretHead');
    }
  }

  for (const style of [
    'sugar',
    'aphid',
    'seed',
    'amber_mushrooms',
    'nectar_flower',
    'berry_bush',
    'sweet_bulb',
    'honeycomb_mound',
    'violet_fungus',
  ] as const) {
    const res = lib.createResourceRig(style, false);
    assert.ok(countMeshes(res.root) >= 6, `Resource ${style} should have >=6 parts`);
  }

  assert.doesNotThrow(() => lib.dispose());
});
