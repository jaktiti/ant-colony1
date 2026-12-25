/**
 * Ant Colony - StarCraft II Arcade Sim
 * Full-Viewport Title Screen with Map Selection (3 Square Sizes, Fixed vs Random layouts)
 */

import React, { useState } from 'react';
import {
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Users,
  Compass,
  Flame,
} from 'lucide-react';
import { sound } from '../game/audio';
import { MapSizeId, MapLayoutId, QueenType, MAP_SIZES, MAP_LAYOUTS } from '../game/types';
import titleCavernBg from '../assets/images/title_cavern_bg_1798152784745.jpg';

interface TitleScreenProps {
  onStartGame: (isEndless?: boolean, mapSize?: MapSizeId, mapLayout?: MapLayoutId, queenType?: QueenType) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenLobby?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  isMuted,
  onToggleMute,
  onOpenLobby,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<MapSizeId>('medium');
  const selectedLayout: MapLayoutId = 'random';
  const [selectedQueen, setSelectedQueen] = useState<QueenType>('standard');

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const currentSizeCfg = MAP_SIZES[selectedSize];
  const currentLayoutCfg = MAP_LAYOUTS[selectedLayout];

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between items-center bg-[#070504] text-amber-50 select-none overflow-y-auto safe-top safe-bottom p-3 sm:p-5 md:p-7">
      {/* Bespoke Subterranean Cavern Key-Art Backdrop with Rich Dark Fallback */}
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
        {/* Measured Contrast Scrim for Crisp Typography & Panel Readability */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#070504]/80 via-[#070504]/55 to-[#070504]/92" />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, transparent 25%, rgba(7, 5, 4, 0.72) 100%)',
          }}
        />
      </div>

      {/* Top Bar with Mute, Fullscreen & Mode Badge */}
      <div className="w-full max-w-5xl flex justify-between items-center z-10 gap-2 mb-2">
        <div className="flex items-center gap-1.5 sm:gap-2 px-3 py-1 bg-[#120c08]/90 border border-amber-700/60 rounded text-[11px] sm:text-xs font-mono text-amber-300 shadow-lg">
          <Shield className="w-3.5 h-3.5 text-amber-400" />
          <span>INSPIRÉ DE L&apos;ARCADE SC2 · MAP CARRÉE</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleFullscreen}
            className="p-2 bg-[#140e0a]/90 hover:bg-[#1f1610] border border-amber-800/60 rounded cursor-pointer transition-colors text-amber-300 shadow-lg"
            title="Plein écran (Recommandé sur mobile)"
            aria-label="Plein écran"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onToggleMute}
            tabIndex={-1}
            className="p-2 bg-[#140e0a]/90 hover:bg-[#1f1610] border border-amber-800/60 rounded cursor-pointer transition-colors text-amber-300 shadow-lg"
            title={isMuted ? 'Activer le son' : 'Couper le son'}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex flex-col items-center text-center max-w-3xl z-10 my-auto w-full">
        {/* Sculpted Display Title + App Emblem */}
        <div className="mb-2.5 relative flex flex-col items-center">
          <div className="flex items-center justify-center gap-3 sm:gap-4">
            <img
              src="/app-logo.svg"
              alt="Logo Ant Colony"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-amber-500/70 bg-black object-contain shadow-[0_6px_24px_rgba(207,166,78,0.35)] shrink-0"
            />
            <div className="flex flex-col items-start text-left">
              <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-black tracking-[0.12em] uppercase text-transparent bg-clip-text bg-gradient-to-b from-amber-100 via-amber-400 to-amber-700 drop-shadow-[0_4px_20px_rgba(245,158,11,0.45)] leading-none">
                ANT COLONY
              </h1>
              <p className="text-amber-300/95 font-mono tracking-[0.18em] text-[10px] sm:text-xs uppercase mt-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                Simulation RTS 3D Souterraine · Haute Qualité
              </p>
            </div>
          </div>
          <div className="w-48 h-[2px] bg-gradient-to-r from-transparent via-amber-500/80 to-transparent mt-2" />
        </div>

        {/* MAP SELECTION DECK (Square 4 Sizes + Fixed & Random layouts + Queen) */}
        <div className="w-full bg-[#110c09]/92 border border-amber-800/75 rounded-lg p-3 sm:p-4 my-2.5 text-left shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between mb-3 border-b border-amber-900/50 pb-2">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400" />
              <span className="text-xs sm:text-sm font-mono font-bold uppercase text-amber-200">
                Génération de Carte (Format Carré)
              </span>
            </div>
            <span className="text-[10px] sm:text-[11px] font-mono text-amber-300 bg-amber-950/90 px-2 py-0.5 rounded border border-amber-700/70">
              {currentSizeCfg.badge} · {currentLayoutCfg.name.split(' (')[0]}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            {/* Options list */}
            <div className="md:col-span-8 flex flex-col gap-3">
              {/* 1. Map Size: 4 distinct choices (Petite 28², Moyenne 36², Grande 44², Colossale 65²) */}
              <div>
                <label className="text-[11px] font-mono uppercase text-neutral-300 block mb-1.5 font-semibold flex items-center justify-between">
                  <span>Taille de la Carte (4 Formats) :</span>
                  <span className="text-[10px] text-amber-500 font-normal">Map 100% carrée</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['small', 'medium', 'large', 'colossal'] as MapSizeId[]).map((sizeId) => {
                    const cfg = MAP_SIZES[sizeId];
                    const active = selectedSize === sizeId;
                    return (
                      <button
                        key={sizeId}
                        type="button"
                        onClick={() => setSelectedSize(sizeId)}
                        className={`p-2 rounded text-left border cursor-pointer transition-all ${
                          active
                            ? 'bg-amber-950/80 border-amber-500 text-amber-100 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                            : 'bg-neutral-950/60 border-neutral-800 hover:border-neutral-700 text-neutral-400'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold font-mono">
                          <span>{cfg.name}</span>
                          <span className={`text-[10px] ${active ? 'text-amber-400' : 'text-neutral-500'}`}>
                            {cfg.gridSize}²
                          </span>
                        </div>
                        <div className="text-[10px] text-neutral-400 mt-0.5 truncate">
                          {cfg.gridSize}x{cfg.gridSize} ({cfg.worldSize}px)
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Terrain Generation: Organic Border Caverns (Zero Islands, >=7 blocks border) */}
              <div>
                <label className="text-[11px] font-mono uppercase text-neutral-300 block mb-1.5 font-semibold flex items-center justify-between">
                  <span>Génération du Terrain :</span>
                  <span className="text-[10px] text-amber-500 font-normal">Sans îlots · Bords ≥ 7 blocs</span>
                </label>
                <div className="p-2.5 rounded text-left border bg-amber-950/70 border-amber-500/80 text-amber-100 shadow-[0_0_12px_rgba(245,158,11,0.2)] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span>{currentLayoutCfg.icon}</span>
                      <span>Cavernes Sauvages</span>
                    </div>
                    <div className="text-[10px] text-amber-200/80 mt-0.5">
                      Aléatoire · Bords organiques continus (≥ 7 blocs), aucun îlot, clairière centrale dégagée
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-900/60 border border-amber-600/50 text-amber-200 shrink-0">
                    Actif
                  </span>
                </div>
              </div>

              {/* 3. Reine de la Colonie (Standard vs Fire) */}
              <div>
                <label className="text-[11px] font-mono uppercase text-neutral-300 block mb-1.5 font-semibold flex items-center justify-between">
                  <span>Reine de la Colonie :</span>
                  <span className="text-[10px] text-orange-400 font-normal">Reine Fire = Titans Cracheurs Météores</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedQueen('standard')}
                    className={`p-2 rounded text-left border cursor-pointer transition-all ${
                      selectedQueen === 'standard'
                        ? 'bg-amber-950/80 border-amber-500 text-amber-100 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                        : 'bg-neutral-950/60 border-neutral-800 hover:border-neutral-700 text-neutral-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold font-mono text-amber-400">
                      <span>👑 Reine Standard</span>
                    </div>
                    <div className="text-[10px] text-neutral-400 mt-0.5 truncate">
                      Titans CaC blindés · Acide classique
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedQueen('fire')}
                    className={`p-2 rounded text-left border cursor-pointer transition-all ${
                      selectedQueen === 'fire'
                        ? 'bg-orange-950/80 border-orange-500 text-orange-100 shadow-[0_0_12px_rgba(249,115,22,0.35)]'
                        : 'bg-neutral-950/60 border-neutral-800 hover:border-neutral-700 text-neutral-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-bold font-mono text-orange-400">
                      <span className="flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-orange-500" />
                        Reine Fire
                      </span>
                    </div>
                    <div className="text-[10px] text-orange-300/80 mt-0.5 truncate">
                      Titans Cracheurs (Météores) · Boules de feu
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Tactical Visual Mini Preview */}
            <div className="md:col-span-4 flex flex-col items-center justify-center bg-[#0c0806]/90 p-2.5 rounded border border-amber-900/50">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 mb-1.5 font-bold">
                Aperçu Tactique
              </div>
              <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded bg-[#0a0705] border border-amber-900/50 overflow-hidden flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full p-1">
                  {/* Solid continuous outer earth (>=7 blocks thick, attached to edges, zero islands) */}
                  <rect x="2" y="2" width="96" height="96" fill="#2e1c11" stroke="#5c3822" strokeWidth="1.5" />
                  {/* Organic non-linear inner cavern cavity */}
                  <path
                    d="M 24,25 Q 37,18 52,24 Q 68,19 77,28 Q 82,42 75,55 Q 81,70 72,77 Q 58,82 44,75 Q 29,81 22,71 Q 18,56 25,42 Q 19,32 24,25 Z"
                    fill="#120c08"
                    stroke="#78472a"
                    strokeWidth="1.5"
                  />

                  {/* Central empty cleared zone ("zone vide au centre") */}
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
              <span className="text-[9px] font-mono text-neutral-400 text-center mt-1.5">
                Bords continus ≥ 7 blocs · Sans îlots
              </span>
            </div>
          </div>
        </div>

        {/* Primary Start CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full justify-center">
          <button
            data-start="true"
            onClick={() => {
              sound.playHatch();
              onStartGame(false, selectedSize, selectedLayout, selectedQueen);
            }}
            className="w-full sm:w-auto px-5 py-3 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-neutral-950 font-black tracking-widest uppercase rounded shadow-[0_0_25px_rgba(245,158,11,0.4)] hover:shadow-[0_0_35px_rgba(245,158,11,0.6)] cursor-pointer transition-all transform hover:-translate-y-0.5 active:translate-y-0 text-xs sm:text-sm flex items-center justify-center gap-2"
          >
            <Swords className="w-4 h-4 text-neutral-950" />
            <span>CAMPAGNE (10 VAGUES)</span>
          </button>

          <button
            onClick={() => {
              sound.playHatch();
              onStartGame(true, selectedSize, selectedLayout, selectedQueen);
            }}
            className="w-full sm:w-auto px-5 py-3 bg-gradient-to-r from-purple-700 to-indigo-600 hover:from-purple-600 hover:to-indigo-500 text-amber-100 font-black tracking-widest uppercase rounded shadow-[0_0_25px_rgba(168,85,247,0.4)] hover:shadow-[0_0_35px_rgba(168,85,247,0.6)] cursor-pointer transition-all transform hover:-translate-y-0.5 active:translate-y-0 text-xs sm:text-sm flex items-center justify-center gap-2 border border-purple-400/50"
          >
            <Sparkles className="w-4 h-4 text-purple-200" />
            <span>SURVIE INFINIE</span>
          </button>

          <button
            onClick={() => {
              sound.playHatch();
              onOpenLobby?.();
            }}
            className="w-full sm:w-auto px-5 py-3 bg-gradient-to-r from-emerald-700 to-teal-600 hover:from-emerald-600 hover:to-teal-500 text-emerald-100 font-black tracking-widest uppercase rounded shadow-[0_0_25px_rgba(16,185,129,0.4)] hover:shadow-[0_0_35px_rgba(16,185,129,0.6)] cursor-pointer transition-all transform hover:-translate-y-0.5 active:translate-y-0 text-xs sm:text-sm flex items-center justify-center gap-2 border border-emerald-400/50"
          >
            <Users className="w-4 h-4 text-emerald-200" />
            <span>SALONS P2P / MULTI</span>
          </button>
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3.5 sm:mt-4 w-full text-left">
          <div className="p-2.5 bg-[#110c09]/90 border border-amber-900/50 rounded shadow-lg">
            <span className="text-amber-300 text-xs font-mono font-bold block mb-0.5">REINE BRISEUSE DE MURS</span>
            <span className="text-neutral-300 text-[11px]">Cassez les blocs de terre et roche pour ouvrir des couloirs.</span>
          </div>
          <div className="p-2.5 bg-[#110c09]/90 border border-purple-900/50 rounded shadow-lg">
            <span className="text-purple-300 text-xs font-mono font-bold block mb-0.5">MUCUS & BÂTIMENTS</span>
            <span className="text-neutral-300 text-[11px]">Bâtissez sur le mucus dégagé : Forager Nest, Nids et Casernes.</span>
          </div>
          <div className="p-2.5 bg-[#110c09]/90 border border-red-900/50 rounded shadow-lg">
            <span className="text-red-300 text-xs font-mono font-bold block mb-0.5">BAVE RALENTISSANTE</span>
            <span className="text-neutral-300 text-[11px]">Recherchez l&apos;amélioration pour ralentir les assaillants !</span>
          </div>
        </div>
      </div>

      {/* Flat borderless control hint line in bottom safe margin */}
      <div className="z-10 text-center font-mono text-[10px] sm:text-[11px] text-neutral-400 border-t border-neutral-800/80 pt-2 pb-1 w-full max-w-4xl flex flex-col gap-0.5">
        <div className="text-amber-400/90 font-bold">
          📱 Tactile : 1 doigt pour Ordre / Creuser · 2 doigts pour Glisser & Zoomer · Boutons rapides
        </div>
        <div className="text-neutral-500 text-[10px] hidden sm:block">
          PC : Clic Gauche Glisser Marquee · Clic Droit Ordre/Creuser · WASD Caméra · Espace Reine
        </div>
      </div>
    </div>
  );
};
