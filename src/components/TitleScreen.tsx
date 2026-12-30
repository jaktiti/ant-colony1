/**
 * Ant Colony - StarCraft II Arcade Sim
 * Streamlined 2-Step Dark Fantasy Title Screen:
 * 1. Main Menu: Emblem, display title, dynamic version, and strictly 3 forged mode buttons
 * 2. Mode Configuration: Appears only after selecting Campagne or Survie Infinie
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Users,
  User,
  Check,
  Flame,
  Crown,
  ArrowLeft,
  ChevronRight,
  Play,
  Settings,
} from 'lucide-react';
import { sound } from '../game/audio';
import { getBuildMeta } from '../game/desktopUpdater';
import { MAX_PSEUDO_LENGTH, validatePseudo } from '../game/playerProfile';
import { MapSizeId, MapLayoutId, QueenType, MAP_SIZES } from '../game/types';
import { FantasyButton } from './FantasyButton';
import titleCavernBg from '../assets/images/title_cavern_bg_1798152784745.jpg';
import appLogoSvg from '../assets/app-logo.svg';

interface TitleScreenProps {
  onStartGame: (isEndless?: boolean, mapSize?: MapSizeId, mapLayout?: MapLayoutId, queenType?: QueenType) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenReleaseNotes?: () => void;
  onOpenLobby?: () => void;
  pseudo: string;
  onChangePseudo: (next: string) => void;
}

type SelectedSoloMode = 'campaign' | 'endless' | null;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  isMuted,
  onToggleMute,
  onOpenSettings,
  onOpenReleaseNotes,
  onOpenLobby,
  pseudo,
  onChangePseudo,
}) => {
  const { version } = getBuildMeta();
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );
  const [selectedMode, setSelectedMode] = useState<SelectedSoloMode>(null);
  const [selectedSize, setSelectedSize] = useState<MapSizeId>('medium');
  const selectedLayout: MapLayoutId = 'random';
  const [selectedQueen, setSelectedQueen] = useState<QueenType>('standard');
  const [pseudoError, setPseudoError] = useState<string | null>(null);
  const pseudoInputRef = useRef<HTMLInputElement | null>(null);
  const pseudoValidation = validatePseudo(pseudo);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedMode !== null) {
        setSelectedMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedMode]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  const handleLaunchSolo = () => {
    if (!selectedMode) return;
    sound.playHatch();
    onStartGame(selectedMode === 'endless', selectedSize, selectedLayout, selectedQueen);
  };

  const handleOpenMultiplayer = () => {
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      setPseudoError(check.error || 'Indiquez votre pseudo pour le multijoueur.');
      pseudoInputRef.current?.focus();
      return;
    }
    setPseudoError(null);
    onChangePseudo(check.cleaned);
    sound.playHatch();
    onOpenLobby?.();
  };

  const currentSizeCfg = MAP_SIZES[selectedSize];

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between items-center bg-[#070504] text-amber-50 select-none overflow-y-auto safe-top safe-bottom safe-left safe-right p-4 sm:p-6 md:p-8 [@media(max-height:540px)]:p-2.5">
      {/* Full-Viewport Subterranean Cavern Key-Art Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, #2a1829 0%, #140c08 52%, #070504 100%)',
        }}
      >
        <img
          src={titleCavernBg}
          alt="Caverne souterraine bioluminescente de la colonie de fourmis"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#070504]/82 via-[#070504]/52 to-[#070504]/92" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, transparent 20%, rgba(7, 5, 4, 0.8) 100%)',
          }}
        />
      </div>

      {/* Minimal Top Utility Strip: Forged Icon Medallions (Top-Right Only) */}
      <header className="w-full max-w-5xl flex justify-end items-center z-10 gap-4">
        <div className="flex items-center gap-2.5 [@media(max-height:540px)]:gap-1.5">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="df-btn-icon w-10 h-10 [@media(max-height:540px)]:w-8 [@media(max-height:540px)]:h-8 flex items-center justify-center cursor-pointer"
            title="Plein écran"
            aria-label="Plein écran"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            tabIndex={-1}
            className="df-btn-icon w-10 h-10 [@media(max-height:540px)]:w-8 [@media(max-height:540px)]:h-8 flex items-center justify-center cursor-pointer"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            data-testid="open-settings-btn"
            onClick={onOpenSettings}
            className="df-btn-icon w-10 h-10 [@media(max-height:540px)]:w-8 [@media(max-height:540px)]:h-8 flex items-center justify-center cursor-pointer"
            title="Paramètres"
            aria-label="Paramètres"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center Stage: Either 3-Button Dark Fantasy Main Menu OR Forged Match Configuration */}
      <main className="relative z-10 my-auto w-full flex flex-col items-center justify-center py-6 [@media(max-height:540px)]:py-1">
        {selectedMode === null ? (
          /* ============================================================= */
          /* STEP 1: MAIN MENU — EMBLEM, TITLE & 3 FORGED BUTTONS          */
          /* ============================================================= */
          <div className="w-full max-w-xl flex flex-col items-center text-center [@media(max-height:540px)_and_(min-width:600px)]:flex-row [@media(max-height:540px)_and_(min-width:600px)]:max-w-3xl [@media(max-height:540px)_and_(min-width:600px)]:justify-center [@media(max-height:540px)_and_(min-width:600px)]:gap-8">
            <div className="flex flex-col items-center text-center shrink-0">
              <img
                src={appLogoSvg}
                alt="Logo Ant Colony"
                data-testid="title-logo"
                referrerPolicy="no-referrer"
                className="w-20 h-20 sm:w-24 sm:h-24 [@media(max-height:540px)]:w-16 [@media(max-height:540px)]:h-16 rounded-2xl border border-[#d4a34c]/75 bg-black object-contain shadow-[0_12px_40px_rgba(207,166,78,0.35),inset_0_0_0_2px_rgba(0,0,0,0.7)] mb-4 [@media(max-height:540px)]:mb-2.5"
              />

              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl [@media(max-height:540px)]:text-3xl font-black tracking-[0.12em] uppercase text-transparent bg-clip-text bg-gradient-to-b from-[#fff2c8] via-[#d9a441] to-[#8a5518] drop-shadow-[0_6px_24px_rgba(217,154,49,0.38)] leading-none whitespace-nowrap">
                ANT COLONY
              </h1>

              {/* Dark Fantasy Engraved Diamond Divider */}
              <div className="flex items-center justify-center gap-3 my-5 [@media(max-height:540px)]:my-3 w-56 [@media(max-height:540px)]:w-44" aria-hidden="true">
                <div className="flex-1 h-px bg-gradient-to-r from-transparent via-[#c79440]/75 to-[#e5ba6a]/85" />
                <div className="w-2 h-2 rotate-45 border border-[#e5ba6a]/90 bg-[#3d250c] shadow-[0_0_8px_rgba(229,186,106,0.5)]" />
                <div className="flex-1 h-px bg-gradient-to-l from-transparent via-[#c79440]/75 to-[#e5ba6a]/85" />
              </div>
            </div>

            {/* Player Public Pseudo + 3 Forged Dark Fantasy Mode Buttons */}
            <div className="w-full max-w-md [@media(max-height:540px)_and_(min-width:600px)]:max-w-sm flex flex-col gap-3.5 [@media(max-height:540px)]:gap-2">
              <div
                className={`w-full rounded-lg bg-[#0d0907]/92 border px-3 py-2 [@media(max-height:540px)]:py-1.5 text-left transition-colors shadow-[inset_0_1px_0_rgba(255,222,150,0.08)] ${
                  pseudoError
                    ? 'border-rose-500/80 ring-1 ring-rose-500/40'
                    : 'border-amber-800/60 focus-within:border-amber-400/85'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-amber-300/90 shrink-0" />
                  <label
                    htmlFor="title-pseudo-input"
                    className="font-display text-[11px] font-bold uppercase tracking-[0.12em] text-amber-200/90 shrink-0"
                  >
                    Pseudo
                  </label>
                  <input
                    ref={pseudoInputRef}
                    id="title-pseudo-input"
                    data-testid="title-pseudo-input"
                    type="text"
                    value={pseudo}
                    maxLength={MAX_PSEUDO_LENGTH}
                    autoComplete="nickname"
                    placeholder="Votre pseudo public..."
                    onChange={(e) => {
                      onChangePseudo(e.target.value);
                      if (pseudoError) setPseudoError(null);
                    }}
                    className="flex-1 min-w-0 bg-transparent text-sm font-mono font-bold text-amber-50 placeholder:text-stone-500 placeholder:font-normal focus:outline-none"
                  />
                  {pseudoValidation.valid && (
                    <Check
                      className="w-4 h-4 text-emerald-400 shrink-0"
                      aria-label="Pseudo valide"
                    />
                  )}
                </div>
                {pseudoError && (
                  <p
                    role="alert"
                    data-testid="title-pseudo-error"
                    className="text-[11px] font-mono text-rose-300 mt-1.5 pl-6"
                  >
                    {pseudoError}
                  </p>
                )}
              </div>

              <nav
                aria-label="Modes de jeu"
                className="w-full flex flex-col gap-3.5 [@media(max-height:540px)]:gap-2"
              >
                <FantasyButton
                  variant="gold"
                  size="banner"
                  className="[@media(max-height:540px)]:min-h-[54px] [@media(max-height:540px)]:py-2"
                  icon={<Swords className="w-5 h-5" />}
                  titleText="Campagne"
                  subtitle="10 vagues progressives jusqu'à la victoire"
                  rightAdornment={<ChevronRight className="w-5 h-5 text-[#f2cb79]" />}
                  onClick={() => {
                    sound.playHatch();
                    setSelectedMode('campaign');
                  }}
                />

                <FantasyButton
                  variant="amethyst"
                  size="banner"
                  className="[@media(max-height:540px)]:min-h-[54px] [@media(max-height:540px)]:py-2"
                  icon={<Sparkles className="w-5 h-5" />}
                  titleText="Survie Infinie"
                  subtitle="Vagues illimitées et boss croissants"
                  rightAdornment={<ChevronRight className="w-5 h-5 text-[#cba9f2]" />}
                  onClick={() => {
                    sound.playHatch();
                    setSelectedMode('endless');
                  }}
                />

                <FantasyButton
                  variant="emerald"
                  size="banner"
                  className="[@media(max-height:540px)]:min-h-[54px] [@media(max-height:540px)]:py-2"
                  icon={<Users className="w-5 h-5" />}
                  titleText="Multijoueur"
                  subtitle="Salons en ligne, mot de passe & liste d'amis"
                  rightAdornment={<ChevronRight className="w-5 h-5 text-[#8adbb8]" />}
                  onClick={handleOpenMultiplayer}
                />
              </nav>
            </div>
          </div>
        ) : (
          /* ============================================================= */
          /* STEP 2: MATCH CONFIGURATION — APPEARS ONLY AFTER MODE PICK    */
          /* ============================================================= */
          <section
            aria-label="Configuration de la partie"
            className="df-panel w-full max-w-3xl rounded-xl p-5 sm:p-6"
          >
            {/* Config Header with Forged Iron Back Action */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-amber-800/45">
              <div className="flex items-center gap-3 min-w-0">
                <FantasyButton
                  variant="iron"
                  size="sm"
                  icon={<ArrowLeft className="w-4 h-4" />}
                  onClick={() => setSelectedMode(null)}
                  className="shrink-0"
                >
                  Retour
                </FantasyButton>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-amber-100 truncate">
                    {selectedMode === 'campaign' ? 'Campagne (10 vagues)' : 'Survie Infinie'}
                  </h2>
                  <p className="text-xs text-stone-400 truncate">
                    Configuration de la partie · {currentSizeCfg.badge}
                  </p>
                </div>
              </div>

              {onOpenReleaseNotes ? (
                <button
                  type="button"
                  onClick={onOpenReleaseNotes}
                  className="text-xs font-mono text-amber-300/90 hover:text-amber-200 hover:underline underline-offset-4 tabular-nums shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 rounded px-1 py-0.5 transition-colors"
                  title="Afficher les notes de mise à jour"
                  aria-label={`Notes de mise à jour version ${version}`}
                >
                  v{version}
                </button>
              ) : (
                <span className="text-xs font-mono text-amber-300/90 tabular-nums shrink-0">
                  v{version}
                </span>
              )}
            </div>

            {/* Config Body */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 py-5 items-center">
              <div className="md:col-span-8 flex flex-col gap-5">
                {/* 1. Map Size — Carved Stone Selector Plaques */}
                <div>
                  <div className="flex items-center justify-between text-xs text-amber-100/90 font-semibold mb-2">
                    <span>Taille de la carte</span>
                    <span className="text-stone-400 font-mono font-normal">Format carré</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(['small', 'medium', 'large', 'colossal'] as MapSizeId[]).map((sizeId) => {
                      const cfg = MAP_SIZES[sizeId];
                      const active = selectedSize === sizeId;
                      return (
                        <button
                          key={sizeId}
                          type="button"
                          onClick={() => setSelectedSize(sizeId)}
                          className={`df-option min-h-[56px] p-2.5 text-left cursor-pointer ${
                            active ? 'df-option-gold text-amber-100' : 'text-stone-400 hover:text-amber-100/90'
                          }`}
                        >
                          <div className="font-display text-xs font-bold tracking-wide text-amber-100/95">
                            {cfg.name}
                          </div>
                          <div className={`text-[11px] mt-1 font-mono tabular-nums ${active ? 'text-amber-300' : 'text-stone-400'}`}>
                            {cfg.gridSize}×{cfg.gridSize}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Queen Selection — Carved Reliquary Plaques */}
                <div>
                  <div className="flex items-center justify-between text-xs text-amber-100/90 font-semibold mb-2">
                    <span>Reine de la colonie</span>
                    <span className="text-stone-400 font-normal">Style de combat</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedQueen('standard')}
                      className={`df-option min-h-[64px] p-3 text-left cursor-pointer ${
                        selectedQueen === 'standard' ? 'df-option-gold text-amber-100' : 'text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display text-xs font-bold tracking-wider uppercase text-amber-200">
                        <Crown className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Reine Standard</span>
                      </div>
                      <div className="text-[11px] text-stone-400 mt-1">
                        Titans mêlée blindés · Acide classique
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedQueen('fire')}
                      className={`df-option min-h-[64px] p-3 text-left cursor-pointer ${
                        selectedQueen === 'fire' ? 'df-option-crimson text-orange-100' : 'text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-display text-xs font-bold tracking-wider uppercase text-orange-200">
                        <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                        <span>Reine Fire</span>
                      </div>
                      <div className="text-[11px] text-orange-200/75 mt-1">
                        Titans cracheurs météores · Boules de feu
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Tactical Map Preview */}
              <div className="md:col-span-4 flex flex-col items-center justify-center pt-2 md:pt-0 md:pl-4 md:border-l border-amber-900/40">
                <div className="text-xs font-mono text-amber-300/90 mb-2">
                  Aperçu tactique
                </div>
                <div className="relative w-32 h-32 rounded-lg bg-[#0a0705] border border-amber-800/60 shadow-[inset_0_0_16px_rgba(0,0,0,0.85)] overflow-hidden flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="w-full h-full p-1">
                    <rect x="2" y="2" width="96" height="96" fill="#2e1c11" stroke="#5c3822" strokeWidth="1.5" />
                    <path
                      d="M 24,25 Q 37,18 52,24 Q 68,19 77,28 Q 82,42 75,55 Q 81,70 72,77 Q 58,82 44,75 Q 29,81 22,71 Q 18,56 25,42 Q 19,32 24,25 Z"
                      fill="#120c08"
                      stroke="#78472a"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="33"
                      y="33"
                      width="34"
                      height="34"
                      fill="rgba(245, 158, 11, 0.12)"
                      stroke="#f59e0b"
                      strokeWidth="1.2"
                      strokeDasharray="3,2"
                      rx="3"
                    />
                    <text x="50" y="51" fill="#f59e0b" fontSize="6" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
                      CLAIRIÈRE
                    </text>
                    <text x="50" y="57.5" fill="#fbbf24" fontSize="4.5" fontFamily="monospace" textAnchor="middle">
                      VIDE
                    </text>
                    <text x="50" y="13" fill="#a8a29e" fontSize="4.5" fontFamily="monospace" textAnchor="middle">
                      TERRE ≥ 7 BLOCS
                    </text>
                  </svg>
                </div>
                <p className="text-[11px] font-mono text-stone-400 text-center mt-2">
                  Cavernes Sauvages · Sans îlots
                </p>
              </div>
            </div>

            {/* Launch Primary Forged Action */}
            <div className="pt-4 border-t border-amber-800/45 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-mono text-stone-400">
                {currentSizeCfg.name} ({currentSizeCfg.gridSize}×{currentSizeCfg.gridSize}) ·{' '}
                {selectedQueen === 'fire' ? 'Reine Fire' : 'Reine Standard'}
              </span>

              <FantasyButton
                variant={selectedMode === 'campaign' ? 'gold' : 'amethyst'}
                size="lg"
                data-start="true"
                icon={<Play className="w-4 h-4 fill-current" />}
                onClick={handleLaunchSolo}
                className="w-full sm:w-auto"
              >
                Lancer la partie
              </FantasyButton>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Bottom Footer (kept per user design) */}
      <footer className="z-10 w-full max-w-5xl text-center text-[11px] font-mono text-stone-500 pt-2 [@media(max-height:540px)]:pt-0.5">
        <span>Ant Colony</span>
        <span aria-hidden="true" className="mx-2">·</span>
        {onOpenReleaseNotes ? (
          <button
            type="button"
            data-testid="app-version"
            onClick={onOpenReleaseNotes}
            className="tabular-nums text-stone-400 hover:text-amber-300 hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 rounded px-1 py-0.5 transition-colors"
            title="Voir le journal des mises à jour"
            aria-label={`Version ${version} — Voir le journal des mises à jour`}
          >
            Version {version}
          </button>
        ) : (
          <span data-testid="app-version" className="tabular-nums">Version {version}</span>
        )}
      </footer>
    </div>
  );
};
