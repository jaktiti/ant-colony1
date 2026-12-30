/**
 * Ant Colony - Dark Fantasy Full Settings Modal
 * Controls Display & Graphics, Gameplay & Audio, and Interactive Keybind Rebinding.
 * All settings persist in localStorage and apply live to ThreeWorldRenderer, Engine, Audio & Electron/Browser.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Settings,
  Monitor,
  Sliders,
  Keyboard,
  X,
  RotateCcw,
  Volume2,
  VolumeX,
  Play,
  Check,
  AlertCircle,
  Cpu,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  ShieldCheck,
  LogOut,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  DisplayMode,
  GameSettings,
  GraphicsQualityPreset,
  HOTKEY_ACTION_LIST,
  HotkeyActionId,
  ParticleDensity,
  RESOLUTION_OPTIONS,
  ResolutionPreset,
  CameraPresetSetting,
  applyQualityPreset,
  createDefaultSettings,
  formatKeyCode,
  rebindHotkey,
} from '../game/settings';
import { sound } from '../game/audio';
import { detectActiveGpuInfo } from '../game/gpuInfo';
import { useFirebase } from '../firebase/FirebaseContext';
import { isValidAccountId, maskAccountId, normalizeAccountId } from '../firebase/socialUtils';
import { FantasyButton } from './FantasyButton';

type SettingsTab = 'graphics' | 'gameplay' | 'keybinds' | 'account';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings, meta?: { displayChanged?: boolean; syncFogOfWar?: boolean }) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('graphics');
  const [capturingAction, setCapturingAction] = useState<HotkeyActionId | null>(null);
  const [keybindFeedback, setKeybindFeedback] = useState<{
    tone: 'info' | 'warn';
    text: string;
  } | null>(null);

  // Account ID Tab state
  const {
    user,
    authReady,
    accountId,
    profile,
    authBusy,
    authError,
    authNotice,
    clearAuthMessages,
    createGeneratedAccountId,
    restoreAccountById,
    signOutUser,
  } = useFirebase();
  const [revealAccountId, setRevealAccountId] = useState(false);
  const [copiedAccountId, setCopiedAccountId] = useState(false);
  const [restoreInput, setRestoreInput] = useState('');
  const [pendingActionConfirm, setPendingActionConfirm] = useState<'restore' | 'signout' | null>(
    null
  );

  const isDesktopHost =
    typeof window !== 'undefined' && Boolean(window.antDesktop?.isDesktop);
  const gpuInfo = useMemo(() => detectActiveGpuInfo(), []);

  // Capture physical keyboard key when rebinding an action
  useEffect(() => {
    if (!capturingAction) return;

    const handleCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setCapturingAction(null);
        setKeybindFeedback(null);
        return;
      }

      const result = rebindHotkey(settings.keybinds, capturingAction, e.code);
      if (result.rejectedReason) {
        setKeybindFeedback({ tone: 'warn', text: result.rejectedReason });
        return;
      }

      const nextSettings: GameSettings = {
        ...settings,
        keybinds: result.keybinds,
      };
      onChange(nextSettings);
      setCapturingAction(null);

      if (result.swappedWith) {
        const swappedMeta = HOTKEY_ACTION_LIST.find((a) => a.id === result.swappedWith);
        setKeybindFeedback({
          tone: 'info',
          text: `Touche ${formatKeyCode(e.code)} assignée · échangée avec « ${swappedMeta?.label ?? result.swappedWith} ».`,
        });
      } else {
        setKeybindFeedback({
          tone: 'info',
          text: `Touche ${formatKeyCode(e.code)} enregistrée.`,
        });
      }
    };

    window.addEventListener('keydown', handleCaptureKey, true);
    return () => window.removeEventListener('keydown', handleCaptureKey, true);
  }, [capturingAction, settings, onChange]);

  // Cancel capture when switching tabs
  const handleSelectTab = (tab: SettingsTab) => {
    setCapturingAction(null);
    setKeybindFeedback(null);
    setPendingActionConfirm(null);
    clearAuthMessages();
    setActiveTab(tab);
  };

  const handleCopyAccountId = () => {
    if (!accountId) return;
    navigator.clipboard?.writeText(accountId).then(() => {
      setCopiedAccountId(true);
      setTimeout(() => setCopiedAccountId(false), 2500);
    });
  };

  const handleCreateAccountId = async () => {
    setPendingActionConfirm(null);
    const res = await createGeneratedAccountId();
    if (res.ok) {
      setRevealAccountId(true);
    }
  };

  const handleSubmitRestoreId = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeAccountId(restoreInput);
    if (!isValidAccountId(normalized)) {
      await restoreAccountById(restoreInput);
      return;
    }
    if (user && pendingActionConfirm !== 'restore') {
      setPendingActionConfirm('restore');
      return;
    }
    setPendingActionConfirm(null);
    const ok = await restoreAccountById(normalized);
    if (ok) {
      setRestoreInput('');
      setRevealAccountId(false);
    }
  };

  const handleResetDefaults = () => {
    setCapturingAction(null);
    setKeybindFeedback({
      tone: 'info',
      text: 'Paramètres par défaut restaurés.',
    });
    const defaults = createDefaultSettings();
    onChange(defaults, { displayChanged: true, syncFogOfWar: true });
  };

  const updatePartial = (
    patch: Partial<GameSettings>,
    meta?: { displayChanged?: boolean; syncFogOfWar?: boolean }
  ) => {
    onChange({ ...settings, ...patch }, meta);
  };

  const renderToggleRow = (
    id: string,
    label: string,
    description: string,
    checked: boolean,
    onToggle: (next: boolean) => void
  ) => (
    <div className="flex items-center justify-between gap-4 py-2 border-b border-amber-900/30 last:border-b-0">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block text-xs sm:text-sm font-semibold text-amber-100 cursor-pointer"
        >
          {label}
        </label>
        <p className="text-[11px] text-stone-400 leading-snug mt-0.5">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onToggle(!checked)}
        className={`df-hud-btn shrink-0 min-w-[92px] px-3 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider cursor-pointer transition-colors ${
          checked ? 'df-hud-btn-emerald text-emerald-200' : 'text-stone-400'
        }`}
      >
        {checked ? 'Actif' : 'Désactivé'}
      </button>
    </div>
  );

  const groupedKeybinds: Array<{
    category: 'selection' | 'orders' | 'buildings';
    title: string;
    accent: string;
  }> = [
    { category: 'selection', title: 'Sélection & Caméra', accent: 'text-amber-300' },
    { category: 'orders', title: 'Ordres Tactiques', accent: 'text-rose-300' },
    { category: 'buildings', title: 'Construction (Reine)', accent: 'text-sky-300' },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/82 p-3 sm:p-5 select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      data-testid="settings-modal"
      onClick={() => {
        if (!capturingAction) onClose();
      }}
    >
      <div
        className="df-panel w-full max-w-3xl max-h-[90vh] rounded-xl flex flex-col overflow-hidden text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="df-hud-header flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-5 h-5 text-amber-300 shrink-0" />
            <h2
              id="settings-modal-title"
              className="font-display text-base sm:text-lg font-black tracking-[0.12em] uppercase text-amber-200 truncate"
            >
              Paramètres
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="df-btn-icon w-9 h-9 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Fermer les paramètres"
            title="Fermer [Échap]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Catégories de paramètres"
          className="grid grid-cols-4 gap-1.5 px-4 sm:px-6 pt-2.5 pb-2.5 bg-[#0c0907]/90 border-b border-amber-900/45 shrink-0"
        >
          {(
            [
              { id: 'graphics', label: 'Affichage & 3D', shortLabel: '3D', icon: Monitor },
              { id: 'gameplay', label: 'Gameplay & Audio', shortLabel: 'Jeu', icon: Sliders },
              { id: 'keybinds', label: 'Raccourcis', shortLabel: 'Touches', icon: Keyboard },
              { id: 'account', label: 'Compte & ID', shortLabel: 'Compte', icon: KeyRound },
            ] as const
          ).map(({ id, label, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`settings-tab-${id}`}
                onClick={() => handleSelectTab(id)}
                className={`df-hud-btn min-h-[42px] px-1.5 sm:px-3 py-1.5 sm:py-2 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 font-display text-[10px] sm:text-xs font-bold tracking-normal sm:tracking-wider uppercase cursor-pointer ${
                  active ? 'df-hud-btn-gold text-amber-100' : 'text-stone-400 hover:text-amber-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">{label}</span>
                <span className="sm:hidden whitespace-nowrap leading-none">{shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-3.5 space-y-3.5">
          {/* =============================================================== */}
          {/* TAB 1: AFFICHAGE & GRAPHISMES                                    */}
          {/* =============================================================== */}
          {activeTab === 'graphics' && (
            <div className="space-y-3.5">
              {/* Detected GPU Hardware Card */}
              <div
                data-testid="settings-gpu-card"
                className="p-3 rounded-lg bg-[#100c09]/95 border border-amber-900/50 flex flex-col gap-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu
                      className={`w-4 h-4 shrink-0 ${
                        gpuInfo.vendor === 'nvidia'
                          ? 'text-emerald-400'
                          : gpuInfo.vendor === 'amd'
                          ? 'text-rose-400'
                          : gpuInfo.isHardwareAccelerated
                          ? 'text-amber-300'
                          : 'text-amber-500'
                      }`}
                    />
                    <span className="font-display text-[11px] font-bold uppercase tracking-[0.12em] text-amber-200">
                      Carte graphique détectée
                    </span>
                  </div>
                  <span
                    data-testid="settings-gpu-status"
                    className={`text-[11px] font-mono font-semibold ${
                      gpuInfo.isHardwareAccelerated
                        ? gpuInfo.vendor === 'nvidia'
                          ? 'text-emerald-300'
                          : gpuInfo.vendor === 'amd'
                          ? 'text-rose-300'
                          : 'text-sky-300'
                        : 'text-amber-300'
                    }`}
                  >
                    {gpuInfo.isHardwareAccelerated
                      ? `${gpuInfo.vendorLabel} · Accélération GPU`
                      : 'Rendu logiciel CPU'}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pl-6">
                  <span
                    data-testid="settings-gpu-name"
                    title={gpuInfo.rawRenderer || gpuInfo.displayName}
                    className="text-xs sm:text-sm font-mono font-bold text-amber-50 break-words"
                  >
                    {gpuInfo.displayName}
                  </span>
                  {gpuInfo.backend && (
                    <span className="text-[11px] font-mono text-stone-400 shrink-0">
                      {gpuInfo.backend}
                    </span>
                  )}
                </div>

                {!gpuInfo.isHardwareAccelerated && (
                  <p className="text-[11px] text-stone-400 leading-snug pl-6">
                    Sous Windows, assignez le jeu en « Haute performance » dans Paramètres &gt; Système &gt; Écran &gt; Graphiques pour forcer votre carte NVIDIA ou AMD.
                  </p>
                )}
              </div>

              {/* Display Mode */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-200">
                    Mode d’affichage
                  </span>
                  <span className="text-[11px] font-mono text-stone-400">
                    {isDesktopHost ? 'Fenêtre Windows native' : 'Navigateur & Plein écran'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'windowed', label: 'Fenêtré' },
                      { id: 'borderless', label: 'Sans bordure' },
                      { id: 'fullscreen', label: 'Plein écran' },
                    ] as Array<{ id: DisplayMode; label: string }>
                  ).map((mode) => {
                    const active = settings.displayMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        data-testid={`display-mode-${mode.id}`}
                        onClick={() =>
                          updatePartial({ displayMode: mode.id }, { displayChanged: true })
                        }
                        className={`df-option min-h-[44px] px-2.5 py-2 text-center font-display text-xs font-bold tracking-wide cursor-pointer ${
                          active
                            ? 'df-option-gold text-amber-100'
                            : 'text-stone-400 hover:text-amber-100'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Resolution + Graphics Quality Preset */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="settings-resolution"
                    className="block font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-200 mb-2"
                  >
                    Résolution
                  </label>
                  <select
                    id="settings-resolution"
                    data-testid="settings-resolution-select"
                    value={settings.resolution}
                    onChange={(e) =>
                      updatePartial(
                        { resolution: e.target.value as ResolutionPreset },
                        { displayChanged: true }
                      )
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#120d0a] border border-amber-800/65 text-sm font-mono text-amber-100 focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    {RESOLUTION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-[#120d0a] text-amber-100">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-stone-400 mt-1.5">
                    {isDesktopHost
                      ? 'Redimensionne la fenêtre en mode Fenêtré et calibre le rendu 3D.'
                      : 'Calibre la netteté interne du moteur 3D WebGL.'}
                  </p>
                </div>

                <div>
                  <span className="block font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-200 mb-2">
                    Qualité graphique
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'low', label: 'Faible' },
                        { id: 'medium', label: 'Moy.' },
                        { id: 'high', label: 'Haute' },
                        { id: 'ultra', label: 'Ultra' },
                      ] as Array<{ id: GraphicsQualityPreset; label: string }>
                    ).map((preset) => {
                      const active = settings.qualityPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`quality-preset-${preset.id}`}
                          onClick={() => onChange(applyQualityPreset(settings, preset.id))}
                          className={`df-option min-h-[44px] px-1.5 py-2 text-center font-display text-[11px] font-bold tracking-wide cursor-pointer ${
                            active
                              ? 'df-option-gold text-amber-100'
                              : 'text-stone-400 hover:text-amber-100'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-stone-400 mt-1.5">
                    Ajuste automatiquement l’échelle 3D, les ombres et les particules.
                  </p>
                </div>
              </div>

              {/* Render Scale Slider */}
              <div className="p-3 rounded-lg bg-[#100c09]/90 border border-amber-900/45 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-render-scale"
                      className="text-xs sm:text-sm font-semibold text-amber-100"
                    >
                      Échelle de rendu 3D
                    </label>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {Math.round(settings.renderScale * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-render-scale"
                    type="range"
                    min={50}
                    max={150}
                    step={5}
                    value={Math.round(settings.renderScale * 100)}
                    onChange={(e) =>
                      updatePartial({ renderScale: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-stone-500 mt-0.5">
                    <span>50% (Fluide)</span>
                    <span>100% (Natif)</span>
                    <span>150% (Super-net)</span>
                  </div>
                </div>

                {/* Particle Density */}
                <div className="pt-2 border-t border-amber-900/35">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs sm:text-sm font-semibold text-amber-100">
                      Densité des particules & effets
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'low', label: 'Faible' },
                        { id: 'medium', label: 'Moyenne' },
                        { id: 'high', label: 'Élevée' },
                      ] as Array<{ id: ParticleDensity; label: string }>
                    ).map((opt) => {
                      const active = settings.particleDensity === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePartial({ particleDensity: opt.id })}
                          className={`df-option min-h-[38px] px-2 py-1.5 text-center font-mono text-xs font-semibold cursor-pointer ${
                            active
                              ? 'df-option-gold text-amber-100'
                              : 'text-stone-400 hover:text-amber-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Default 3D Camera Angle */}
                <div className="pt-2 border-t border-amber-900/35">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs sm:text-sm font-semibold text-amber-100">
                      Angle caméra 3D par défaut
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'tactical', label: 'Tactique (62° · Vue large)' },
                        { id: 'cinematic', label: 'Cinématique (40° · Plongée)' },
                      ] as Array<{ id: CameraPresetSetting; label: string }>
                    ).map((opt) => {
                      const active = settings.cameraPreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updatePartial({ cameraPreset: opt.id })}
                          className={`df-option min-h-[38px] px-2.5 py-1.5 text-center font-mono text-xs font-semibold cursor-pointer ${
                            active
                              ? 'df-option-gold text-amber-100'
                              : 'text-stone-400 hover:text-amber-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Graphics Toggles */}
              <div className="px-3.5 py-1 rounded-lg bg-[#100c09]/90 border border-amber-900/45">
                {renderToggleRow(
                  'settings-shadows',
                  'Ombres 3D dynamiques',
                  'Ombres portées en temps réel sur les fourmis, parois et structures.',
                  settings.shadows,
                  (shadows) => updatePartial({ shadows })
                )}
                {renderToggleRow(
                  'settings-screen-shake',
                  'Secousses d’écran',
                  'Impacts lors des bris de murs, attaques de Titans et chutes de boss.',
                  settings.screenShake,
                  (screenShake) => updatePartial({ screenShake })
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: GAMEPLAY & AUDIO                                          */}
          {/* =============================================================== */}
          {activeTab === 'gameplay' && (
            <div className="space-y-5">
              {/* Camera Controls */}
              <div className="p-3.5 rounded-lg bg-[#100c09]/90 border border-amber-900/45 space-y-4">
                <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-300">
                  Caméra & Contrôles RTS
                </h3>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-pan-speed"
                      className="text-xs sm:text-sm font-semibold text-amber-100"
                    >
                      Vitesse de déplacement caméra
                    </label>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {Math.round(settings.cameraPanSpeed * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-pan-speed"
                    type="range"
                    min={50}
                    max={200}
                    step={10}
                    value={Math.round(settings.cameraPanSpeed * 100)}
                    onChange={(e) =>
                      updatePartial({ cameraPanSpeed: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-zoom-sens"
                      className="text-xs sm:text-sm font-semibold text-amber-100"
                    >
                      Sensibilité du zoom molette
                    </label>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {Math.round(settings.zoomSensitivity * 100)}%
                    </span>
                  </div>
                  <input
                    id="settings-zoom-sens"
                    type="range"
                    min={50}
                    max={200}
                    step={10}
                    value={Math.round(settings.zoomSensitivity * 100)}
                    onChange={(e) =>
                      updatePartial({ zoomSensitivity: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="pt-1 border-t border-amber-900/35">
                  {renderToggleRow(
                    'settings-edge-pan',
                    'Défilement aux bords de l’écran',
                    'Déplace la caméra lorsque le curseur touche les bords de la fenêtre.',
                    settings.edgePanning,
                    (edgePanning) => updatePartial({ edgePanning })
                  )}
                  {renderToggleRow(
                    'settings-fog-default',
                    'Brouillard de guerre actif par défaut',
                    'Masque les zones non explorées au lancement et dans la partie en cours.',
                    settings.fogOfWarDefault,
                    (fogOfWarDefault) =>
                      updatePartial({ fogOfWarDefault }, { syncFogOfWar: true })
                  )}
                </div>
              </div>

              {/* Audio */}
              <div className="p-3.5 rounded-lg bg-[#100c09]/90 border border-amber-900/45 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-300">
                    Audio
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      sound.setMasterVolume(settings.masterVolume);
                      if (settings.muted) {
                        updatePartial({ muted: false });
                        sound.setMuted(false);
                      }
                      sound.playUpgrade();
                    }}
                    className="df-hud-btn px-2.5 py-1 text-[11px] font-mono font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Tester</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="settings-volume"
                      className="text-xs sm:text-sm font-semibold text-amber-100 flex items-center gap-2"
                    >
                      {settings.muted || settings.masterVolume === 0 ? (
                        <VolumeX className="w-4 h-4 text-rose-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-amber-300" />
                      )}
                      <span>Volume principal</span>
                    </label>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                      {settings.muted ? 'Muet' : `${settings.masterVolume}%`}
                    </span>
                  </div>
                  <input
                    id="settings-volume"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.masterVolume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      updatePartial({
                        masterVolume: vol,
                        muted: vol === 0 ? true : false,
                      });
                    }}
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>

                <div className="pt-1 border-t border-amber-900/35">
                  {renderToggleRow(
                    'settings-muted',
                    'Couper tous les sons',
                    'Désactive immédiatement les effets sonores de la colonie.',
                    settings.muted,
                    (muted) => updatePartial({ muted })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: RACCOURCIS CLAVIER                                        */}
          {/* =============================================================== */}
          {activeTab === 'keybinds' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-[#100c09]/95 border border-amber-800/50 text-xs">
                <span className="text-stone-300">
                  Cliquez sur une touche pour la modifier. Appuyez sur{' '}
                  <kbd className="df-kbd px-1.5 py-0.5 rounded text-amber-200 font-mono text-[10px]">
                    Échap
                  </kbd>{' '}
                  pour annuler.
                </span>
                <span className="text-[11px] font-mono text-stone-400 shrink-0">
                  Caméra : ZQSD / Flèches
                </span>
              </div>

              {keybindFeedback && (
                <div
                  role="status"
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-mono border ${
                    keybindFeedback.tone === 'warn'
                      ? 'bg-rose-950/75 border-rose-500/60 text-rose-200'
                      : 'bg-emerald-950/70 border-emerald-500/55 text-emerald-200'
                  }`}
                >
                  {keybindFeedback.tone === 'warn' ? (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0" />
                  )}
                  <span>{keybindFeedback.text}</span>
                </div>
              )}

              <div className="space-y-4">
                {groupedKeybinds.map((group) => {
                  const items = HOTKEY_ACTION_LIST.filter((a) => a.category === group.category);
                  return (
                    <div
                      key={group.category}
                      className="rounded-lg bg-[#100c09]/90 border border-amber-900/45 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-[#16100b] border-b border-amber-900/40">
                        <h3
                          className={`font-display text-[11px] font-bold uppercase tracking-[0.14em] ${group.accent}`}
                        >
                          {group.title}
                        </h3>
                      </div>

                      <div className="divide-y divide-amber-900/25">
                        {items.map((item) => {
                          const isCapturing = capturingAction === item.id;
                          const code = settings.keybinds[item.id];
                          return (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-2"
                            >
                              <span className="text-xs sm:text-[13px] text-amber-50/95 truncate">
                                {item.label}
                              </span>
                              <button
                                type="button"
                                data-testid={`rebind-${item.id}`}
                                onClick={() => {
                                  setKeybindFeedback(null);
                                  setCapturingAction(isCapturing ? null : item.id);
                                }}
                                className={`df-hud-btn min-w-[96px] min-h-[34px] px-3 py-1 font-mono text-xs font-bold cursor-pointer shrink-0 ${
                                  isCapturing
                                    ? 'df-hud-btn-gold text-amber-100 ring-1 ring-amber-400'
                                    : 'text-amber-200'
                                }`}
                                aria-label={`Modifier le raccourci : ${item.label}`}
                              >
                                {isCapturing ? 'Appuyez…' : formatKeyCode(code)}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: COMPTE & ID PORTABLE (WIN / ANDROID / WEB)               */}
          {/* =============================================================== */}
          {activeTab === 'account' && (
            <div data-testid="settings-account-panel" className="space-y-4 font-mono">
              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 px-3 py-2.5 rounded-lg text-xs border bg-rose-950/75 border-rose-500/60 text-rose-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="flex items-start gap-2 px-3 py-2.5 rounded-lg text-xs border bg-emerald-950/70 border-emerald-500/55 text-emerald-200"
                >
                  <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authNotice}</span>
                </div>
              )}

              {!authReady ? (
                <div className="p-4 rounded-lg bg-[#100c09]/95 border border-amber-900/50 flex items-center gap-2 text-xs text-stone-400">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Vérification de votre session en cours...</span>
                </div>
              ) : user ? (
                /* Signed-in state: secret Account ID card */
                <div className="p-4 rounded-lg bg-[#100c09]/95 border border-emerald-700/55 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-emerald-200">
                        Mon ID de connexion (Secret)
                      </h3>
                    </div>
                    <span className="text-[11px] text-emerald-300 font-bold">
                      Connecté · {profile?.pseudo || user.displayName || 'Fourmi'}
                    </span>
                  </div>

                  {accountId ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#090605] border border-amber-700/60 rounded-lg px-3 py-2.5">
                        <span
                          data-testid="settings-account-id-value"
                          className="text-sm sm:text-base font-bold tracking-[0.16em] text-amber-200 select-text"
                        >
                          {revealAccountId ? accountId : maskAccountId(accountId)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid="settings-toggle-reveal-id"
                            onClick={() => setRevealAccountId((prev) => !prev)}
                            className="df-hud-btn px-2.5 py-1.5 text-[11px] font-bold text-stone-200 flex items-center gap-1 cursor-pointer"
                            title={revealAccountId ? 'Masquer votre ID' : 'Afficher votre ID'}
                          >
                            {revealAccountId ? (
                              <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-amber-300" />
                            )}
                            <span>{revealAccountId ? 'Masquer' : 'Afficher'}</span>
                          </button>

                          <button
                            type="button"
                            data-testid="settings-copy-account-id"
                            onClick={handleCopyAccountId}
                            className="df-hud-btn df-hud-btn-gold px-2.5 py-1.5 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Copier votre ID de connexion secret"
                          >
                            {copiedAccountId ? (
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedAccountId ? 'Copié !' : 'Copier'}</span>
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-stone-300 leading-relaxed">
                        Conservez cet ID précieusement (note, gestionnaire de mots de passe…). Il vous permet de retrouver votre compte et votre liste d’amis sur <strong className="text-amber-200">Windows, Android ou Web</strong> après un changement d’appareil ou une réinstallation.
                      </p>
                      <p className="text-[11px] text-amber-300/85 leading-relaxed">
                        Ne partagez jamais cet ID secret : utilisez uniquement votre <strong>Code Ami</strong> (dans l’onglet Amis) pour retrouver vos amis.
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-stone-300 leading-relaxed">
                      Vous êtes connecté avec une session précédente sans ID local enregistré sur cet appareil. Vous pouvez restaurer un ID existant ci-dessous ou créer un nouvel ID portable.
                    </p>
                  )}

                  <div className="pt-2 border-t border-amber-900/35 flex flex-wrap items-center justify-between gap-2">
                    {pendingActionConfirm === 'signout' ? (
                      <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-rose-950/50 border border-rose-700/60 rounded-lg px-3 py-2">
                        <span className="text-[11px] text-rose-200">
                          Avez-vous bien copié votre ID avant de vous déconnecter ?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPendingActionConfirm(null);
                              void signOutUser();
                            }}
                            disabled={authBusy}
                            className="df-hud-btn df-hud-btn-crimson px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Confirmer la déconnexion
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingActionConfirm(null)}
                            className="df-hud-btn px-2.5 py-1 text-[11px] text-stone-300 cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <span className="text-[11px] text-stone-400">
                          Connexion automatique sur cet appareil activée.
                        </span>
                        <button
                          type="button"
                          data-testid="settings-signout-btn"
                          onClick={() => setPendingActionConfirm('signout')}
                          disabled={authBusy}
                          className="df-hud-btn px-3 py-1.5 text-[11px] text-stone-300 hover:text-rose-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Se déconnecter</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                /* Signed-out state: 1-click generate Account ID */
                <div className="p-4 rounded-lg bg-[#100c09]/95 border border-amber-700/60 space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                    <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-200">
                      Créer un ID de connexion (Sans e-mail ni mot de passe)
                    </h3>
                  </div>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    Cliquez ci-dessous pour générer automatiquement votre ID unique de compte. Il connecte votre colonie aux salons multijoueur centralisés et à la liste d’amis sur Windows, Android et Web.
                  </p>
                  <FantasyButton
                    type="button"
                    variant="gold"
                    size="md"
                    data-testid="settings-create-account-id-btn"
                    disabled={authBusy}
                    icon={<KeyRound className="w-4 h-4" />}
                    onClick={() => void handleCreateAccountId()}
                    className="w-full sm:w-auto"
                  >
                    {authBusy ? 'Création en cours...' : 'Créer mon ID'}
                  </FantasyButton>
                </div>
              )}

              {/* Restore existing Account ID (available both signed-out and signed-in) */}
              <form
                onSubmit={handleSubmitRestoreId}
                className="p-4 rounded-lg bg-[#100c09]/90 border border-amber-900/45 space-y-3"
              >
                <div>
                  <h3 className="font-display text-xs font-bold uppercase tracking-[0.12em] text-amber-200 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      {user ? 'Restaurer / Changer d’ID de compte' : 'Restaurer un ID existant'}
                    </span>
                  </h3>
                  <p className="text-[11px] text-stone-400 mt-1 leading-relaxed">
                    Vous avez réinstallé le jeu ou changé d’appareil (PC ↔ Android) ? Saisissez votre ID à 16 caractères pour retrouver instantanément votre compte et vos amis.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    data-testid="settings-restore-id-input"
                    value={restoreInput}
                    onChange={(e) => {
                      setRestoreInput(normalizeAccountId(e.target.value));
                      setPendingActionConfirm(null);
                    }}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    maxLength={19}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="ID de compte à restaurer"
                    className="flex-1 bg-[#090605] border border-amber-800/65 rounded-md px-3 py-2 text-xs sm:text-sm text-amber-100 font-bold uppercase tracking-[0.14em] focus:outline-none focus:border-amber-400"
                  />
                  <FantasyButton
                    type="submit"
                    variant="emerald"
                    size="sm"
                    data-testid="settings-restore-id-submit"
                    disabled={authBusy || !restoreInput.trim()}
                    className="shrink-0"
                  >
                    {authBusy
                      ? 'Connexion...'
                      : pendingActionConfirm === 'restore'
                      ? 'Confirmer le changement'
                      : 'Restaurer mon ID'}
                  </FantasyButton>
                </div>

                {pendingActionConfirm === 'restore' && user && (
                  <p className="text-[11px] text-amber-300 bg-amber-950/45 border border-amber-600/50 rounded px-2.5 py-1.5">
                    Attention : vous allez basculer vers un autre compte. Assurez-vous d’avoir copié votre ID actuel si vous souhaitez le conserver, puis cliquez à nouveau sur « Confirmer le changement ».
                  </p>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Bottom Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0c0907]/95 border-t border-amber-900/45 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <FantasyButton
            variant="iron"
            size="sm"
            data-testid="settings-reset-btn"
            icon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={handleResetDefaults}
          >
            Réinitialiser
          </FantasyButton>

          <div className="flex items-center gap-3 ml-auto">
            <span className="hidden sm:inline text-[11px] font-mono text-stone-400">
              Sauvegardé automatiquement
            </span>
            <FantasyButton
              variant="gold"
              size="sm"
              data-testid="settings-close-btn"
              onClick={onClose}
            >
              Fermer
            </FantasyButton>
          </div>
        </div>
      </div>
    </div>
  );
};
