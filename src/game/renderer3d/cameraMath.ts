/**
 * Ant Colony 3D - Pure Three.js RTS Camera Projection & Ground Raycasting
 * Maps 2D simulation world (wx, wy) <-> Three.js right-handed space (X = wx, Y = height, Z = wy).
 */

import * as THREE from 'three';

export type CameraViewPreset = 'tactical' | 'cinematic';

export interface RtsCameraParams {
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  viewWidth: number;
  viewHeight: number;
  pitchDeg?: number;
  fovDeg?: number;
  shakeX?: number;
  shakeY?: number;
}

export const CAMERA_PRESET_PITCH: Record<CameraViewPreset, number> = {
  tactical: 62,
  cinematic: 40,
};

export const DEFAULT_RTS_FOV = 40;

const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _projVec = new THREE.Vector3();

/**
 * Updates a Three.js PerspectiveCamera to match the RTS viewport center, zoom, and pitch angle.
 * Target point on ground plane Y = 0 is:
 *   targetX = cameraX + (viewWidth / 2) / cameraZoom
 *   targetZ = cameraY + (viewHeight / 2) / cameraZoom
 */
export function applyRtsCameraTransform(
  camera: THREE.PerspectiveCamera,
  params: RtsCameraParams
): { targetX: number; targetZ: number; distance: number } {
  const vw = Math.max(1, params.viewWidth);
  const vh = Math.max(1, params.viewHeight);
  const zoom = Math.max(0.35, params.cameraZoom);
  const fov = params.fovDeg ?? DEFAULT_RTS_FOV;
  const pitchDeg = THREE.MathUtils.clamp(params.pitchDeg ?? CAMERA_PRESET_PITCH.tactical, 28, 82);
  const shakeX = params.shakeX ?? 0;
  const shakeY = params.shakeY ?? 0;

  const targetX = params.cameraX + (vw * 0.5) / zoom;
  const targetZ = params.cameraY + (vh * 0.5) / zoom;

  const visibleH = vh / zoom;
  const halfFovRad = THREE.MathUtils.degToRad(fov * 0.5);
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);

  // Calibrate distance so vertical ground footprint closely matches classic RTS zoom scale
  // while keeping perspective depth dramatic and readable.
  const pitchCompensation = 0.52 / Math.max(0.55, Math.sin(pitchRad) * 0.65 + 0.35);
  const distance = (visibleH * pitchCompensation) / Math.tan(halfFovRad);

  const camHeight = distance * Math.sin(pitchRad);
  const camBackZ = distance * Math.cos(pitchRad);

  const aspect = vw / vh;
  if (Math.abs(camera.aspect - aspect) > 0.0001 || Math.abs(camera.fov - fov) > 0.001) {
    camera.aspect = aspect;
    camera.fov = fov;
    camera.near = Math.max(10, distance * 0.04);
    camera.far = Math.max(8500, distance * 6.5);
    camera.updateProjectionMatrix();
  }

  camera.position.set(targetX + shakeX, camHeight, targetZ + camBackZ + shakeY);
  camera.lookAt(targetX + shakeX, 0, targetZ + shakeY);
  camera.updateMatrixWorld(true);

  return { targetX, targetZ, distance };
}

/**
 * Raycasts a screen CSS pixel (sx, sy) onto the Y = 0 subterranean floor plane.
 * Returns simulation world coordinates { x: wx, y: wy } where X = wx, Z = wy.
 */
export function raycastScreenToGround(
  sx: number,
  sy: number,
  viewWidth: number,
  viewHeight: number,
  camera: THREE.PerspectiveCamera
): { x: number; y: number } {
  const vw = Math.max(1, viewWidth);
  const vh = Math.max(1, viewHeight);
  _ndc.set((sx / vw) * 2 - 1, -(sy / vh) * 2 + 1);
  _raycaster.setFromCamera(_ndc, camera);

  const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
  if (hit) {
    return { x: hit.x, y: hit.z };
  }
  return { x: camera.position.x, y: camera.position.z };
}

/**
 * Projects a 3D world coordinate (wx, heightY, wy) into screen CSS pixels (sx, sy).
 */
export function projectWorldToScreen(
  wx: number,
  wy: number,
  heightY: number,
  viewWidth: number,
  viewHeight: number,
  camera: THREE.PerspectiveCamera
): { x: number; y: number; visible: boolean } {
  _projVec.set(wx, heightY, wy).project(camera);
  const visible = _projVec.z >= -1 && _projVec.z <= 1;
  return {
    x: (_projVec.x * 0.5 + 0.5) * viewWidth,
    y: (-_projVec.y * 0.5 + 0.5) * viewHeight,
    visible,
  };
}

/**
 * Converts simulation heading angle (radians in XY plane where 0 = +X, PI/2 = +Y)
 * into Three.js Y-axis rotation for a model built facing +X in XZ ground plane.
 */
export function simAngleToThreeYaw(simAngle: number): number {
  return -simAngle;
}
