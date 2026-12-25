/**
 * Ant Colony - StarCraft II Arcade Sim
 * Streamlined 2-Step Title Screen:
 * 1. Main Menu: Emblem, display title, dynamic version, and strictly 3 mode buttons
 * 2. Mode Configuration: Appears only after selecting Campagne or Survie Infinie
 */

import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Users,
  Flame,
  Crown,
  ArrowLeft,
  ChevronRight,
  Play,
} from 'lucide-react';
import { sound } from '../game/audio';
import { getBuildMeta } from '../game/desktopUpdater';
import { MapSizeId, MapLayoutId, QueenType, MAP_SIZES } from '../game/types';
import titleCavernBg from '../assets/images/title_cavern_bg_1798152784745.jpg';

interface TitleScreenProps {
  onStartGame: (isEndless?: boolean, mapSize?: MapSizeId, mapLayout?: MapLayoutId, queenType?: QueenType) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenLobby?: () => void;
}

type SelectedSoloMode = 'campaign' | 'endless' | null;

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  isMuted,
  onToggleMute,
  onOpenLobby,
}) => {
  const { version } = getBuildMeta();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedMode, setSelectedMode] = useState<SelectedSoloMode>(null);
  const [selectedSize, setSelectedSize] = useState<MapSizeId>('medium');
  const selectedLayout: MapLayoutId = 'random';
  const [selectedQueen, setSelectedQueen] = useState<QueenType>('standard');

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

  const currentSizeCfg = MAP_SIZES[selectedSize];

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between items-center bg-[#070504] text-amber-50 select-none overflow-y-auto safe-top safe-bottom safe-left safe-right p-4 sm:p-6 md:p-8">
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
        <div className="absolute inset-0 bg-gradient-to-b from-[#070504]/80 via-[#070504]/50 to-[#070504]/92" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, transparent 20%, rgba(7, 5, 4, 0.78) 100%)',
          }}
        />
      </div>

      {/* Minimal Top Utility Strip: Clean Unboxed Version + Audio/Fullscreen */}
      <header className="w-full max-w-5xl flex justify-between items-center z-10 gap-4">
        <div className="flex items-center gap-2 text-xs font-mono text-amber-200/80 tabular-nums">
          <span>Ant Colony</span>
          <span aria-hidden="true" className="text-amber-600/70">·</span>
          <span data-testid="app-version" className="text-amber-300 font-bold">
            v{version}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-10 h-10 flex items-center justify-center bg-[#120c08]/85 hover:bg-[#1e150f] border border-amber-800/50 rounded-lg cursor-pointer transition-colors text-amber-300"
            title="Plein écran"
            aria-label="Plein écran"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            tabIndex={-1}
            className="w-10 h-10 flex items-center justify-center bg-[#120c08]/85 hover:bg-[#1e150f] border border-amber-800/50 rounded-lg cursor-pointer transition-colors text-amber-300"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Center Stage: Either 3-Button Main Menu OR Mode Configuration */}
      <main className="relative z-10 my-auto w-full flex flex-col items-center justify-center py-6">
        {selectedMode === null ? (
          /* ============================================================= */
          /* STEP 1: MAIN MENU — EMBLEM, TITLE, VERSION & 3 MODE BUTTONS   */
          /* ============================================================= */
          <div className="w-full max-w-xl flex flex-col items-center text-center">
            <img
              src="/app-logo.svg"
              alt="Logo Ant Colony"
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border border-amber-500/70 bg-black object-contain shadow-[0_12px_40px_rgba(207,166,78,0.35)] mb-4"
            />

            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-black tracking-[0.12em] uppercase text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-400 to-amber-700 drop-shadow-[0_6px_24px_rgba(245,158,11,0.4)] leading-none whitespace-nowrap">
              ANT COLONY
            </h1>

            <p className="mt-2.5 text-xs sm:text-sm font-mono text-amber-200/80 tracking-wider">
              RTS 3D Souterrain · v{version}
            </p>

            <div className="w-40 h-px bg-gradient-to-r from-transparent via-amber-500/70 to-transparent my-6" />

            {/* Strictly 3 Main Menu Mode Buttons */}
            <nav
              aria-label="Modes de jeu"
              className="w-full max-w-md flex flex-col gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  sound.playHatch();
                  setSelectedMode('campaign');
                }}
                className="group w-full min-h-[58px] px-5 py-3.5 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:via-amber-400 hover:to-amber-500 text-stone-950 cursor-pointer transition-all duration-150 transform hover:-translate-y-0.5 active:translate-y-0 shadow-[0_12px_32px_rgba(245,158,11,0.32)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <Swords className="w-5 h-5 text-stone-950 shrink-0" />
                  <div>
                    <div className="text-sm sm:text-base font-black tracking-wide uppercase leading-tight">
                      Campagne
                    </div>
                    <div className="text-xs font-medium text-stone-900/85">
                      10 vagues progressives jusqu&apos;à la victoire
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-stone-950/80 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playHatch();
                  setSelectedMode('endless');
                }}
                className="group w-full min-h-[58px] px-5 py-3.5 rounded-xl bg-[#130e0c]/92 hover:bg-[#1e1517] border border-purple-500/55 hover:border-purple-400/85 text-amber-50 cursor-pointer transition-all duration-150 transform hover:-translate-y-0.5 active:translate-y-0 shadow-[0_10px_28px_rgba(0,0,0,0.65)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <Sparkles className="w-5 h-5 text-purple-300 shrink-0" />
                  <div>
                    <div className="text-sm sm:text-base font-bold tracking-wide uppercase text-purple-100 leading-tight">
                      Survie Infinie
                    </div>
                    <div className="text-xs text-stone-400">
                      Vagues illimitées et boss croissants
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-purple-300/80 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playHatch();
                  onOpenLobby?.();
                }}
                className="group w-full min-h-[58px] px-5 py-3.5 rounded-xl bg-[#110e0c]/92 hover:bg-[#131d19] border border-emerald-600/55 hover:border-emerald-400/85 text-emerald-50 cursor-pointer transition-all duration-150 transform hover:-translate-y-0.5 active:translate-y-0 shadow-[0_10px_28px_rgba(0,0,0,0.65)] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5 text-left">
                  <Users className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-sm sm:text-base font-bold tracking-wide uppercase text-emerald-100 leading-tight">
                      Multijoueur
                    </div>
                    <div className="text-xs text-stone-400">
                      Salons P2P en ligne · Coop, PvP &amp; CTF
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-emerald-400/80 transition-transform duration-150 group-hover:translate-x-0.5 shrink-0" />
              </button>
            </nav>
          </div>
        ) : (
          /* ============================================================= */
          /* STEP 2: MATCH CONFIGURATION — APPEARS ONLY AFTER MODE PICK    */
          /* ============================================================= */
          <section
            aria-label="Configuration de la partie"
            className="w-full max-w-3xl bg-[#110c09]/95 border border-amber-800/65 rounded-xl p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.88)]"
          >
            {/* Config Header with Back Action */}
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-amber-900/50">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedMode(null)}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#1a130e] hover:bg-[#261c14] border border-amber-900/60 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Retour</span>
                </button>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-amber-100 truncate">
                    {selectedMode === 'campaign' ? 'Campagne (10 vagues)' : 'Survie Infinie'}
                  </h2>
                  <p className="text-xs text-stone-400 truncate">
                    Configuration de la partie · {currentSizeCfg.badge}
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono text-amber-300/90 tabular-nums shrink-0">
                v{version}
              </span>
            </div>

            {/* Config Body */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 py-5 items-center">
              <div className="md:col-span-8 flex flex-col gap-5">
                {/* 1. Map Size */}
                <div>
                  <div className="flex items-center justify-between text-xs text-stone-300 font-semibold mb-2">
                    <span>Taille de la carte</span>
                    <span className="text-stone-400 font-mono font-normal">Format carré</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['small', 'medium', 'large', 'colossal'] as MapSizeId[]).map((sizeId) => {
                      const cfg = MAP_SIZES[sizeId];
                      const active = selectedSize === sizeId;
                      return (
                        <button
                          key={sizeId}
                          type="button"
                          onClick={() => setSelectedSize(sizeId)}
                          className={`min-h-[54px] p-2.5 rounded-lg text-left border cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-950/85 border-amber-500 text-amber-100'
                              : 'bg-[#17110d] border-stone-800 hover:border-stone-700 text-stone-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5 text-xs font-bold font-mono">
                            <span className="truncate">{cfg.name}</span>
                            <span className={`shrink-0 ${active ? 'text-amber-400' : 'text-stone-500'}`}>
                              {cfg.gridSize}²
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-400 mt-0.5 font-mono tabular-nums">
                            {cfg.gridSize}×{cfg.gridSize}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Queen Selection */}
                <div>
                  <div className="flex items-center justify-between text-xs text-stone-300 font-semibold mb-2">
                    <span>Reine de la colonie</span>
                    <span className="text-stone-400 font-normal">Style de combat</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setSelectedQueen('standard')}
                      className={`min-h-[60px] p-3 rounded-lg text-left border cursor-pointer transition-colors ${
                        selectedQueen === 'standard'
                          ? 'bg-amber-950/85 border-amber-500 text-amber-100'
                          : 'bg-[#17110d] border-stone-800 hover:border-stone-700 text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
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
                      className={`min-h-[60px] p-3 rounded-lg text-left border cursor-pointer transition-colors ${
                        selectedQueen === 'fire'
                          ? 'bg-orange-950/85 border-orange-500 text-orange-100'
                          : 'bg-[#17110d] border-stone-800 hover:border-stone-700 text-stone-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-orange-300">
                        <Flame className="w-4 h-4 text-orange-500 shrink-0" />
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
                <div className="relative w-32 h-32 rounded-lg bg-[#0a0705] border border-amber-900/50 overflow-hidden flex items-center justify-center">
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

            {/* Launch Primary Action */}
            <div className="pt-4 border-t border-amber-900/50 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-mono text-stone-400">
                {currentSizeCfg.name} ({currentSizeCfg.gridSize}×{currentSizeCfg.gridSize}) ·{' '}
                {selectedQueen === 'fire' ? 'Reine Fire' : 'Reine Standard'}
              </span>

              <button
                type="button"
                data-start="true"
                onClick={handleLaunchSolo}
                className={`w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-lg font-black tracking-wider uppercase text-sm flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 transform hover:-translate-y-0.5 active:translate-y-0 ${
                  selectedMode === 'campaign'
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-stone-950 shadow-[0_10px_28px_rgba(245,158,11,0.35)]'
                    : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-amber-50 shadow-[0_10px_28px_rgba(147,51,234,0.38)]'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Lancer la partie</span>
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Quiet Bottom Footer */}
      <footer className="z-10 w-full max-w-5xl text-center text-[11px] font-mono text-stone-500 pt-2">
        <span>Ant Colony</span>
        <span aria-hidden="true" className="mx-2">·</span>
        <span className="tabular-nums">Version {version}</span>
      </footer>
    </div>
  );
};
