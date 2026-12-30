/**
 * Ant Colony — Persistent Game Settings (Display, Graphics, Gameplay, Audio & Custom Keybinds)
 * Pure helpers + localStorage persistence + real browser/Electron display wiring.
 */

export type DisplayMode = 'windowed' | 'borderless' | 'fullscreen';

export type ResolutionPreset =
  | 'auto'
  | '1280x720'
  | '1366x768'
  | '1600x900'
  | '1920x1080'
  | '2560x1440';

export type GraphicsQualityPreset = 'low' | 'medium' | 'high' | 'ultra';

export type ParticleDensity = 'low' | 'medium' | 'high';

export type CameraPresetSetting = 'tactical' | 'cinematic';

export type HotkeyActionId =
  | 'selectQueen'
  | 'selectQueenAlt'
  | 'selectAllArmy'
  | 'centerSelection'
  | 'cycleSubgroup'
  | 'attackMove'
  | 'moveDisengage'
  | 'holdPosition'
  | 'patrol'
  | 'stopUnits'
  | 'queenBreakWall'
  | 'buildHarvester'
  | 'buildMucus'
  | 'buildDefenseNest'
  | 'buildTurret'
  | 'buildSoldierChamber'
  | 'buildSpitterDen'
  | 'buildTitanChamber';

export type KeybindMap = Record<HotkeyActionId, string>;

export interface GameSettings {
  // Display & Graphics
  displayMode: DisplayMode;
  resolution: ResolutionPreset;
  qualityPreset: GraphicsQualityPreset;
  renderScale: number; // 0.5 .. 1.5
  shadows: boolean;
  particleDensity: ParticleDensity;
  cameraPreset: CameraPresetSetting;
  screenShake: boolean;

  // Gameplay & Audio
  cameraPanSpeed: number; // 0.5 .. 2.0
  edgePanning: boolean;
  zoomSensitivity: number; // 0.5 .. 2.0
  fogOfWarDefault: boolean;
  masterVolume: number; // 0 .. 100
  muted: boolean;

  // Keybinds (KeyboardEvent.code)
  keybinds: KeybindMap;
}

export const SETTINGS_STORAGE_KEY = 'ant_colony_settings_v1';

export const RESOLUTION_OPTIONS: Array<{ id: ResolutionPreset; label: string; width?: number; height?: number }> = [
  { id: 'auto', label: 'Native (Auto)' },
  { id: '1280x720', label: '1280 × 720 (HD)', width: 1280, height: 720 },
  { id: '1366x768', label: '1366 × 768', width: 1366, height: 768 },
  { id: '1600x900', label: '1600 × 900 (HD+)', width: 1600, height: 900 },
  { id: '1920x1080', label: '1920 × 1080 (Full HD)', width: 1920, height: 1080 },
  { id: '2560x1440', label: '2560 × 1440 (QHD)', width: 2560, height: 1440 },
];

export const DEFAULT_KEYBINDS: KeybindMap = {
  selectQueen: 'Space',
  selectQueenAlt: 'Backquote',
  selectAllArmy: 'KeyF',
  centerSelection: 'KeyR',
  cycleSubgroup: 'Tab',
  attackMove: 'KeyQ',
  moveDisengage: 'KeyM',
  holdPosition: 'KeyH',
  patrol: 'KeyP',
  stopUnits: 'KeyX',
  queenBreakWall: 'KeyE',
  buildHarvester: 'KeyB',
  buildMucus: 'KeyJ',
  buildDefenseNest: 'KeyN',
  buildTurret: 'KeyU',
  buildSoldierChamber: 'KeyC',
  buildSpitterDen: 'KeyV',
  buildTitanChamber: 'KeyG',
};

export interface HotkeyActionMeta {
  id: HotkeyActionId;
  category: 'selection' | 'orders' | 'buildings';
  label: string;
}

export const HOTKEY_ACTION_LIST: HotkeyActionMeta[] = [
  // Sélection & Caméra
  { id: 'selectQueen', category: 'selection', label: 'Sélectionner & centrer la Reine' },
  { id: 'selectQueenAlt', category: 'selection', label: 'Sélection Reine (raccourci 2)' },
  { id: 'selectAllArmy', category: 'selection', label: 'Sélectionner toute l’armée' },
  { id: 'centerSelection', category: 'selection', label: 'Centrer caméra sur sélection' },
  { id: 'cycleSubgroup', category: 'selection', label: 'Changer de sous-groupe' },

  // Ordres Tactiques
  { id: 'attackMove', category: 'orders', label: 'Attaque-Mouvement' },
  { id: 'moveDisengage', category: 'orders', label: 'Dégager / Mouvement strict' },
  { id: 'holdPosition', category: 'orders', label: 'Tenir la position' },
  { id: 'patrol', category: 'orders', label: 'Patrouille aller-retour' },
  { id: 'stopUnits', category: 'orders', label: 'Halte (stopper les ordres)' },
  { id: 'queenBreakWall', category: 'orders', label: 'Mode Briser un mur' },

  // Construction (Reine)
  { id: 'buildHarvester', category: 'buildings', label: 'Bâtir : Forager Nest' },
  { id: 'buildMucus', category: 'buildings', label: 'Bâtir : Diffuseur de Mucus' },
  { id: 'buildDefenseNest', category: 'buildings', label: 'Bâtir : Nid Défensif' },
  { id: 'buildTurret', category: 'buildings', label: 'Bâtir : Tourelle Défensive' },
  { id: 'buildSoldierChamber', category: 'buildings', label: 'Bâtir : Caserne de Soldats' },
  { id: 'buildSpitterDen', category: 'buildings', label: 'Bâtir : Repaire de Cracheurs' },
  { id: 'buildTitanChamber', category: 'buildings', label: 'Bâtir : Chambre des Titans' },
];

export function createDefaultSettings(): GameSettings {
  return {
    displayMode: 'windowed',
    resolution: 'auto',
    qualityPreset: 'high',
    renderScale: 1.0,
    shadows: true,
    particleDensity: 'high',
    cameraPreset: 'tactical',
    screenShake: true,
    cameraPanSpeed: 1.0,
    edgePanning: true,
    zoomSensitivity: 1.0,
    fogOfWarDefault: true,
    masterVolume: 80,
    muted: false,
    keybinds: { ...DEFAULT_KEYBINDS },
  };
}

export function applyQualityPreset(
  settings: GameSettings,
  preset: GraphicsQualityPreset
): GameSettings {
  if (preset === 'low') {
    return {
      ...settings,
      qualityPreset: 'low',
      renderScale: 0.7,
      shadows: false,
      particleDensity: 'low',
    };
  }
  if (preset === 'medium') {
    return {
      ...settings,
      qualityPreset: 'medium',
      renderScale: 0.9,
      shadows: false,
      particleDensity: 'medium',
    };
  }
  if (preset === 'high') {
    return {
      ...settings,
      qualityPreset: 'high',
      renderScale: 1.0,
      shadows: true,
      particleDensity: 'high',
    };
  }
  return {
    ...settings,
    qualityPreset: 'ultra',
    renderScale: 1.3,
    shadows: true,
    particleDensity: 'high',
  };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function sanitizeSettings(raw: unknown): GameSettings {
  const defaults = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const src = raw as Partial<GameSettings>;

  const validDisplayModes: DisplayMode[] = ['windowed', 'borderless', 'fullscreen'];
  const validResolutions: ResolutionPreset[] = RESOLUTION_OPTIONS.map((r) => r.id);
  const validPresets: GraphicsQualityPreset[] = ['low', 'medium', 'high', 'ultra'];
  const validParticles: ParticleDensity[] = ['low', 'medium', 'high'];
  const validCamera: CameraPresetSetting[] = ['tactical', 'cinematic'];

  const keybinds: KeybindMap = { ...DEFAULT_KEYBINDS };
  if (src.keybinds && typeof src.keybinds === 'object') {
    for (const action of Object.keys(DEFAULT_KEYBINDS) as HotkeyActionId[]) {
      const val = (src.keybinds as Record<string, unknown>)[action];
      if (typeof val === 'string' && val.trim().length > 0 && val.length <= 24) {
        keybinds[action] = val.trim();
      }
    }
  }

  return {
    displayMode: validDisplayModes.includes(src.displayMode as DisplayMode)
      ? (src.displayMode as DisplayMode)
      : defaults.displayMode,
    resolution: validResolutions.includes(src.resolution as ResolutionPreset)
      ? (src.resolution as ResolutionPreset)
      : defaults.resolution,
    qualityPreset: validPresets.includes(src.qualityPreset as GraphicsQualityPreset)
      ? (src.qualityPreset as GraphicsQualityPreset)
      : defaults.qualityPreset,
    renderScale: clamp(Number(src.renderScale ?? defaults.renderScale), 0.5, 1.5),
    shadows: typeof src.shadows === 'boolean' ? src.shadows : defaults.shadows,
    particleDensity: validParticles.includes(src.particleDensity as ParticleDensity)
      ? (src.particleDensity as ParticleDensity)
      : defaults.particleDensity,
    cameraPreset: validCamera.includes(src.cameraPreset as CameraPresetSetting)
      ? (src.cameraPreset as CameraPresetSetting)
      : defaults.cameraPreset,
    screenShake: typeof src.screenShake === 'boolean' ? src.screenShake : defaults.screenShake,
    cameraPanSpeed: clamp(Number(src.cameraPanSpeed ?? defaults.cameraPanSpeed), 0.5, 2.0),
    edgePanning: typeof src.edgePanning === 'boolean' ? src.edgePanning : defaults.edgePanning,
    zoomSensitivity: clamp(Number(src.zoomSensitivity ?? defaults.zoomSensitivity), 0.5, 2.0),
    fogOfWarDefault:
      typeof src.fogOfWarDefault === 'boolean' ? src.fogOfWarDefault : defaults.fogOfWarDefault,
    masterVolume: Math.round(clamp(Number(src.masterVolume ?? defaults.masterVolume), 0, 100)),
    muted: typeof src.muted === 'boolean' ? src.muted : defaults.muted,
    keybinds,
  };
}

/**
 * Rebinds a hotkey action to `newCode`, automatically swapping if another action already uses `newCode`.
 * Disallows reserved system/camera-pan keys (`Escape`, `Shift*`, `Control*`, `Alt*`, `Meta*`, `Arrow*`).
 */
export function rebindHotkey(
  keybinds: KeybindMap,
  action: HotkeyActionId,
  newCode: string
): { keybinds: KeybindMap; swappedWith?: HotkeyActionId; rejectedReason?: string } {
  if (
    !newCode ||
    newCode === 'Escape' ||
    newCode.startsWith('Shift') ||
    newCode.startsWith('Control') ||
    newCode.startsWith('Alt') ||
    newCode.startsWith('Meta') ||
    newCode.startsWith('Arrow')
  ) {
    return {
      keybinds,
      rejectedReason: 'Touche réservée par le système ou la caméra.',
    };
  }

  const next: KeybindMap = { ...keybinds };
  const prevCode = keybinds[action];
  let swappedWith: HotkeyActionId | undefined;

  for (const other of Object.keys(next) as HotkeyActionId[]) {
    if (other !== action && next[other] === newCode) {
      next[other] = prevCode;
      swappedWith = other;
      break;
    }
  }
  next[action] = newCode;
  return { keybinds: next, swappedWith };
}

/**
 * Formats a KeyboardEvent.code into a clean short French label for HUD badges and Settings UI.
 */
export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (code === 'Space') return 'Espace';
  if (code === 'Backquote') return '²';
  if (code === 'Tab') return 'Tab';
  if (code === 'Enter') return 'Entrée';
  if (code === 'Backspace') return 'Retour';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num${code.slice(6)}`;
  return code;
}

/**
 * Short 1-3 character badge variant for compact 5x3 CommandCard corner hotkeys.
 */
export function formatCompactKeyCode(code: string): string {
  if (!code) return '';
  if (code === 'Space') return 'Esp';
  if (code === 'Backquote') return '²';
  if (code === 'Tab') return 'Tab';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  return code.slice(0, 3);
}

/**
 * Computes effective WebGL pixel ratio capped by both resolution preset and renderScale.
 */
export function computeEffectivePixelRatio(
  devicePixelRatio: number,
  renderScale: number,
  resolution: ResolutionPreset,
  viewportWidth: number,
  viewportHeight: number,
  isSoftwareGl: boolean
): number {
  if (isSoftwareGl) return 1;
  const safeDpr = Math.max(1, Math.min(2, devicePixelRatio || 1));
  let targetRatio = safeDpr * clamp(renderScale, 0.5, 1.5);

  if (resolution !== 'auto' && viewportWidth > 0 && viewportHeight > 0) {
    const preset = RESOLUTION_OPTIONS.find((r) => r.id === resolution);
    if (preset?.width && preset?.height) {
      const widthRatio = preset.width / viewportWidth;
      const heightRatio = preset.height / viewportHeight;
      const resScale = Math.min(widthRatio, heightRatio);
      targetRatio = clamp(resScale * clamp(renderScale, 0.5, 1.5), 0.5, 2.0);
    }
  }

  return Math.round(clamp(targetRatio, 0.5, 2.0) * 100) / 100;
}

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSettings(): GameSettings {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultSettings();
  }
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or iframe privacy-mode errors
  }
}

/**
 * Applies display mode & resolution to native Electron window (if running as .exe)
 * or browser Fullscreen API (if running in web browser).
 */
export async function applyDisplaySettingsToHost(
  displayMode: DisplayMode,
  resolution: ResolutionPreset
): Promise<void> {
  if (typeof window === 'undefined') return;

  const desktop = window.antDesktop;
  if (desktop?.isDesktop && typeof desktop.applyDisplaySettings === 'function') {
    const preset = RESOLUTION_OPTIONS.find((r) => r.id === resolution);
    await desktop
      .applyDisplaySettings({
        displayMode,
        width: preset?.width ?? null,
        height: preset?.height ?? null,
      })
      .catch(() => {});
    return;
  }

  // Browser Fullscreen sync
  try {
    if (displayMode === 'fullscreen') {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      await document.exitFullscreen();
    }
  } catch {
    // Ignore browser fullscreen user-gesture or iframe restrictions
  }
}
