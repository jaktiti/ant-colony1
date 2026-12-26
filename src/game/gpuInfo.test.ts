import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWebGLGpuInfo } from './gpuInfo';

test('parseWebGLGpuInfo parses Windows ANGLE NVIDIA GeForce GPUs cleanly', () => {
  const info = parseWebGLGpuInfo(
    'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Google Inc. (NVIDIA)'
  );
  assert.equal(info.vendor, 'nvidia');
  assert.equal(info.vendorLabel, 'NVIDIA');
  assert.equal(info.displayName, 'NVIDIA GeForce RTX 4070');
  assert.equal(info.backend, 'Direct3D 11');
  assert.equal(info.isHardwareAccelerated, true);
});

test('parseWebGLGpuInfo parses Windows ANGLE AMD Radeon GPUs cleanly', () => {
  const info = parseWebGLGpuInfo(
    'ANGLE (AMD, AMD Radeon RX 7800 XT (0x0000747E) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Google Inc. (AMD)'
  );
  assert.equal(info.vendor, 'amd');
  assert.equal(info.vendorLabel, 'AMD');
  assert.equal(info.displayName, 'AMD Radeon RX 7800 XT');
  assert.equal(info.backend, 'Direct3D 11');
  assert.equal(info.isHardwareAccelerated, true);
});

test('parseWebGLGpuInfo parses Intel and Apple GPUs cleanly', () => {
  const intel = parseWebGLGpuInfo(
    'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Google Inc. (Intel)'
  );
  assert.equal(intel.vendor, 'intel');
  assert.equal(intel.displayName, 'Intel Iris Xe Graphics');
  assert.equal(intel.isHardwareAccelerated, true);

  const apple = parseWebGLGpuInfo(
    'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)',
    'Google Inc. (Apple)'
  );
  assert.equal(apple.vendor, 'apple');
  assert.equal(apple.displayName, 'Apple M2 Pro');
  assert.equal(apple.backend, 'Metal');
  assert.equal(apple.isHardwareAccelerated, true);
});

test('parseWebGLGpuInfo flags SwiftShader and software renderers accurately', () => {
  const swift = parseWebGLGpuInfo(
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
    'Google Inc. (Google)'
  );
  assert.equal(swift.vendor, 'software');
  assert.equal(swift.isHardwareAccelerated, false);
  assert.equal(swift.displayName, 'SwiftShader (Rendu logiciel CPU)');

  const basic = parseWebGLGpuInfo(
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
    'Google Inc. (Microsoft)'
  );
  assert.equal(basic.vendor, 'software');
  assert.equal(basic.isHardwareAccelerated, false);
});

test('parseWebGLGpuInfo handles empty strings safely', () => {
  const empty = parseWebGLGpuInfo('', '');
  assert.equal(empty.vendor, 'unknown');
  assert.equal(empty.isHardwareAccelerated, false);
  assert.equal(empty.displayName, 'Carte graphique non détectée');
});
