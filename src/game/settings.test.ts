import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KEYBINDS,
  applyQualityPreset,
  computeEffectivePixelRatio,
  createDefaultSettings,
  formatCompactKeyCode,
  formatKeyCode,
  rebindHotkey,
  sanitizeSettings,
} from './settings';
import { AntColonyEngine } from './engine';

function createMockCanvas() {
  return {
    width: 1280,
    height: 720,
    style: {},
    parentElement: { clientWidth: 1280, clientHeight: 720 },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    addEventListener: () => {},
    getContext: () => ({
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
    }),
  } as unknown as HTMLCanvasElement;
}

test('sanitizeSettings clamps out-of-range values and falls back safely', () => {
  const cleaned = sanitizeSettings({
    displayMode: 'invalid' as never,
    resolution: '9999x9999' as never,
    qualityPreset: 'extreme' as never,
    renderScale: 5.0,
    cameraPanSpeed: 0.1,
    zoomSensitivity: 99,
    masterVolume: -40,
    shadows: false,
    edgePanning: false,
    keybinds: {
      attackMove: 'KeyZ',
    },
  });

  assert.equal(cleaned.displayMode, 'windowed');
  assert.equal(cleaned.resolution, 'auto');
  assert.equal(cleaned.qualityPreset, 'high');
  assert.equal(cleaned.renderScale, 1.5);
  assert.equal(cleaned.cameraPanSpeed, 0.5);
  assert.equal(cleaned.zoomSensitivity, 2.0);
  assert.equal(cleaned.masterVolume, 0);
  assert.equal(cleaned.shadows, false);
  assert.equal(cleaned.edgePanning, false);
  assert.equal(cleaned.keybinds.attackMove, 'KeyZ');
  assert.equal(cleaned.keybinds.selectQueen, DEFAULT_KEYBINDS.selectQueen);
});

test('applyQualityPreset updates renderScale, shadows and particleDensity together', () => {
  const base = createDefaultSettings();

  const low = applyQualityPreset(base, 'low');
  assert.equal(low.qualityPreset, 'low');
  assert.equal(low.renderScale, 0.7);
  assert.equal(low.shadows, false);
  assert.equal(low.particleDensity, 'low');

  const ultra = applyQualityPreset(base, 'ultra');
  assert.equal(ultra.qualityPreset, 'ultra');
  assert.equal(ultra.renderScale, 1.3);
  assert.equal(ultra.shadows, true);
  assert.equal(ultra.particleDensity, 'high');
});

test('rebindHotkey swaps conflicting bindings cleanly and blocks reserved keys', () => {
  const swapResult = rebindHotkey(DEFAULT_KEYBINDS, 'attackMove', DEFAULT_KEYBINDS.patrol);
  assert.equal(swapResult.rejectedReason, undefined);
  assert.equal(swapResult.swappedWith, 'patrol');
  assert.equal(swapResult.keybinds.attackMove, DEFAULT_KEYBINDS.patrol);
  assert.equal(swapResult.keybinds.patrol, DEFAULT_KEYBINDS.attackMove);

  const rejectedEsc = rebindHotkey(DEFAULT_KEYBINDS, 'attackMove', 'Escape');
  assert.ok(rejectedEsc.rejectedReason);
  assert.equal(rejectedEsc.keybinds.attackMove, DEFAULT_KEYBINDS.attackMove);

  const rejectedArrow = rebindHotkey(DEFAULT_KEYBINDS, 'attackMove', 'ArrowUp');
  assert.ok(rejectedArrow.rejectedReason);
});

test('formatKeyCode and formatCompactKeyCode produce clean French labels', () => {
  assert.equal(formatKeyCode('Space'), 'Espace');
  assert.equal(formatKeyCode('Backquote'), '²');
  assert.equal(formatKeyCode('KeyQ'), 'Q');
  assert.equal(formatKeyCode('Digit4'), '4');
  assert.equal(formatCompactKeyCode('Space'), 'Esp');
  assert.equal(formatCompactKeyCode('KeyM'), 'M');
});

test('computeEffectivePixelRatio respects software WebGL and resolution preset caps', () => {
  assert.equal(computeEffectivePixelRatio(2, 1.5, 'auto', 1920, 1080, true), 1);
  assert.equal(computeEffectivePixelRatio(1, 1.0, 'auto', 1920, 1080, false), 1);
  assert.equal(computeEffectivePixelRatio(1, 1.0, '1280x720', 1920, 1080, false), 0.67);
  assert.equal(computeEffectivePixelRatio(2, 1.5, 'auto', 1920, 1080, false), 2);
});

test('AntColonyEngine honors custom rebound hotkeys and particle density setting', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  try {
    const engine = new AntColonyEngine(createMockCanvas(), {
      onStateUpdate: () => {},
      onGameOver: () => {},
      onVictory: () => {},
    });

    const custom = createDefaultSettings();
    custom.keybinds.attackMove = 'KeyT';
    custom.keybinds.selectQueen = 'KeyK';
    custom.particleDensity = 'low';
    custom.fogOfWarDefault = false;
    engine.applySettings(custom, { syncFogOfWar: true });

    assert.equal(engine.isFogOfWarEnabled, false);

    // Old default KeyQ should no longer trigger attack_move
    assert.equal(engine.handleHotKey('KeyQ'), false);
    assert.equal(engine.commandCursor, null);

    // New rebound KeyT triggers attack_move
    assert.equal(engine.handleHotKey('KeyT'), true);
    assert.equal(engine.commandCursor, 'attack_move');

    // Deselect everything then test rebound selectQueen (KeyK)
    engine.ants.forEach((a) => {
      a.selected = false;
    });
    assert.equal(engine.handleHotKey('KeyK'), true);
    assert.equal(
      engine.ants.some((a) => a.caste === 'queen' && a.selected),
      true
    );

    // Low particle density reduces burst count significantly
    engine.particles = [];
    engine.spawnParticleBurst(100, 100, '#fbbf24', 20);
    assert.equal(engine.particles.length, 7);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

test('loadSettings and saveSettings do not throw when window.localStorage getter throws SecurityError', async () => {
  const { loadSettings, saveSettings } = await import('./settings');
  const prevWindow = (globalThis as { window?: unknown }).window;
  const restrictedWindow = {};
  Object.defineProperty(restrictedWindow, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    },
  });
  (globalThis as { window?: unknown }).window = restrictedWindow;

  try {
    const loaded = loadSettings();
    assert.equal(loaded.qualityPreset, 'high');
    assert.equal(loaded.keybinds.selectQueen, DEFAULT_KEYBINDS.selectQueen);
    assert.doesNotThrow(() => saveSettings(loaded));
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});
