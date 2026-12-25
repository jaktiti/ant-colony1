/**
 * Ant Colony - StarCraft II Arcade Sim
 * Main App Container & State Machine Handshake
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TitleScreen } from './components/TitleScreen';
import { HUD } from './components/HUD';
import { EvolutionModal } from './components/EvolutionModal';
import { PauseModal } from './components/PauseModal';
import { GameOverModal } from './components/GameOverModal';
import { VictoryModal } from './components/VictoryModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { MandatoryUpdateOverlay } from './components/MandatoryUpdateOverlay';
import { AntColonyEngine } from './game/engine';
import {
  ColonyResources,
  WaveInfo,
  AntEntity,
  UpgradesState,
  RunStats,
  BuildingEntity,
  GameMode,
  MapSizeId,
  MapLayoutId,
  QueenType,
} from './game/types';
import { UpgradeCategory } from './game/rules';
import { sound } from './game/audio';

type GameState = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export default function App() {
  const [gameState, setGameState] = useState<GameState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'playing';
      }
    }
    return 'title';
  });

  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isEvolutionOpen, setIsEvolutionOpen] = useState<boolean>(false);
  const [evolutionTab, setEvolutionTab] = useState<UpgradeCategory | 'all'>('queen');
  const [showControlsHelp, setShowControlsHelp] = useState<boolean>(false);
  const [isUpdateBlocked, setIsUpdateBlocked] = useState<boolean>(false);

  // Throttled UI state synced from simulation engine
  const [resources, setResources] = useState<ColonyResources>({
    food: 250,
    larvae: 4,
    maxLarvae: 15,
    population: 0,
    maxPopulation: 15,
  });

  const [wave, setWave] = useState<WaveInfo>({
    waveNumber: 1,
    totalWaves: 10,
    timeRemaining: 45,
    waveDuration: 45,
    incomingWarning: false,
    isWaveActive: false,
    enemyCount: 0,
  });

  const [selectedAnts, setSelectedAnts] = useState<AntEntity[]>([]);
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingEntity | null>(null);
  const [upgrades, setUpgrades] = useState<UpgradesState>({
    queenDamageLevel: 0,
    queenHpLevel: 0,
    queenRegenLevel: 0,
    diggingSpeedLevel: 0,
    queenEnergyRegenLevel: 0,
    workerSpeedLevel: 0,
    workerHarvestSpeedLevel: 0,
    workerArmorLevel: 0,
    soldierDamageLevel: 0,
    soldierArmorLevel: 0,
    soldierAttackSpeedLevel: 0,
    spitterDamageLevel: 0,
    spitterRangeLevel: 0,
    spitterAttackSpeedLevel: 0,
    titanHpLevel: 0,
    titanDamageLevel: 0,
    titanArmorLevel: 0,
    turretDamageLevel: 0,
    turretRangeLevel: 0,
    turretRegenLevel: 0,
    turretHpLevel: 0,
    defenseSlowUpgrade: false,
    combatProductionSpeedLevel: 0,
  });

  const [queenHp, setQueenHp] = useState<number>(800);
  const [maxQueenHp, setMaxQueenHp] = useState<number>(800);
  const [queenEnergy, setQueenEnergy] = useState<number>(250);
  const [maxQueenEnergy, setMaxQueenEnergy] = useState<number>(250);
  const [stealthHarvesterCount, setStealthHarvesterCount] = useState<number>(0);
  const [passiveHarvesterCount, setPassiveHarvesterCount] = useState<number>(0);
  const [commandCursor, setCommandCursor] = useState<'attack_move' | 'patrol' | 'move' | null>(null);
  const [pendingBuildsCount, setPendingBuildsCount] = useState<number>(0);
  const [controlGroups, setControlGroups] = useState<Record<number, number>>({});

  // Multiplayer, Peer-to-Peer & Game Mode State
  const [isLobbyOpen, setIsLobbyOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return Boolean(params.get('room') || params.get('join'));
    }
    return false;
  });
  const [gameMode, setGameMode] = useState<GameMode>('waves');
  const [playerTeam, setPlayerTeam] = useState<'red' | 'blue' | 'green' | 'purple'>('red');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [playerPseudo, setPlayerPseudo] = useState<string>('Fourmi-Alpha');
  const [ctfScores, setCtfScores] = useState<Record<string, number>>({ red: 0, blue: 0, green: 0, purple: 0 });
  const [flagCarrierTeam, setFlagCarrierTeam] = useState<string | null>(null);
  const [pvpQueens, setPvpQueens] = useState<Array<{ team: string; name: string; hp: number; maxHp: number; isAlive: boolean; isPlayer: boolean }>>([]);
  const [mapSize, setMapSize] = useState<MapSizeId>('medium');
  const [mapLayout, setMapLayout] = useState<MapLayoutId>('random');
  const [queenType, setQueenType] = useState<QueenType>('standard');

  const [isEndless, setIsEndless] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('endless') === '1';
    }
    return false;
  });

  const [finalStats, setFinalStats] = useState<RunStats>({
    score: 0,
    enemiesDefeated: 0,
    antsHatched: 0,
    foodGathered: 0,
    dirtExcavated: 0,
    wavesCleared: 0,
    elapsedTime: 0,
    buildingsConstructed: 0,
  });

  const webglContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AntColonyEngine | null>(null);

  // Sync dataset.state with document.body
  useEffect(() => {
    document.body.dataset.state =
      gameState === 'victory' ? 'gameover' : gameState;
  }, [gameState]);

  // Sound mute sync
  const toggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  // Initialize or restart engine
  const initEngine = useCallback(
    (
      endlessMode?: boolean,
      opts?: {
        gameMode?: GameMode;
        playerTeam?: 'red' | 'blue' | 'green' | 'purple';
        roomId?: string;
        flagScoreLimit?: number;
        pseudo?: string;
        mapSize?: MapSizeId;
        mapLayout?: MapLayoutId;
        queenType?: QueenType;
      }
    ) => {
      if (!canvasRef.current) return;

      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }

      const useEndless = endlessMode !== undefined ? endlessMode : isEndless;
      const mode = opts?.gameMode ?? gameMode;
      const team = opts?.playerTeam ?? playerTeam;
      const rId = opts?.roomId !== undefined ? opts.roomId : roomId;
      const pseudo = opts?.pseudo ?? playerPseudo;
      const chosenSize = opts?.mapSize ?? mapSize;
      const chosenLayout = opts?.mapLayout ?? mapLayout;
      const chosenQueen = opts?.queenType ?? queenType;

      const engine = new AntColonyEngine(
        canvasRef.current,
        {
          onStateUpdate: (data) => {
            setResources(data.resources);
            setWave(data.wave);
            setSelectedAnts(data.selectedAnts);
            setSelectedBuilding(data.selectedBuilding);
            setUpgrades(data.upgrades);
            setQueenHp(data.queenHp);
            setMaxQueenHp(data.maxQueenHp);
            setQueenEnergy(data.queenEnergy);
            setMaxQueenEnergy(data.maxQueenEnergy);
            setStealthHarvesterCount(data.stealthHarvesterCount);
            setPassiveHarvesterCount(data.passiveHarvesterCount);
            if (data.ctfScores) setCtfScores(data.ctfScores);
            if (data.flagCarrierTeam !== undefined) setFlagCarrierTeam(data.flagCarrierTeam);
            if (data.pvpQueens) setPvpQueens(data.pvpQueens);
            if (data.queenType) setQueenType(data.queenType);
            if (data.commandCursor !== undefined) setCommandCursor(data.commandCursor);
            if (data.pendingBuildsCount !== undefined) setPendingBuildsCount(data.pendingBuildsCount);
            if (data.controlGroups) setControlGroups(data.controlGroups);
          },
          onGameOver: (stats) => {
            setFinalStats(stats);
            setGameState('gameover');
          },
          onVictory: (stats) => {
            setFinalStats(stats);
            setGameState('victory');
          },
        },
        {
          isEndlessMode: useEndless,
          gameMode: mode,
          playerTeam: team,
          roomId: rId || undefined,
          flagScoreLimit: opts?.flagScoreLimit || 3,
          pseudo,
          mapSize: chosenSize,
          mapLayout: chosenLayout,
          queenType: chosenQueen,
          webglContainer: webglContainerRef.current,
        }
      );

      engineRef.current = engine;
      if (typeof window !== 'undefined') {
        (window as unknown as { __antEngine: AntColonyEngine }).__antEngine = engine;
      }
      engine.start();
    },
    [isEndless, gameMode, playerTeam, roomId, playerPseudo, mapSize, mapLayout, queenType]
  );

  // Start Game handler
  const handleStartGame = useCallback((endless = false, chosenSize: MapSizeId = 'medium', chosenLayout: MapLayoutId = 'random', chosenQueen: QueenType = 'standard') => {
    setIsEndless(endless);
    setMapSize(chosenSize);
    setMapLayout(chosenLayout);
    setQueenType(chosenQueen);
    setGameMode('waves');
    setGameState('playing');
    initEngine(endless, { gameMode: 'waves', mapSize: chosenSize, mapLayout: chosenLayout, queenType: chosenQueen });
  }, [initEngine]);

  const handleStartFromLobby = useCallback(
    (options: {
      gameMode: GameMode;
      isMultiplayer: boolean;
      roomId?: string;
      roomConfig?: any;
      playerTeam?: 'red' | 'blue' | 'green' | 'purple';
      queenType?: QueenType;
      pseudo: string;
      mapSize?: MapSizeId;
      mapLayout?: MapLayoutId;
    }) => {
      setIsLobbyOpen(false);
      setGameMode(options.gameMode);
      if (options.playerTeam) setPlayerTeam(options.playerTeam);
      if (options.roomId) setRoomId(options.roomId);
      if (options.pseudo) setPlayerPseudo(options.pseudo);
      const chosenSize = options.mapSize || options.roomConfig?.mapSize || mapSize;
      const chosenLayout = options.mapLayout || options.roomConfig?.mapLayout || mapLayout;
      const chosenQueen: QueenType = options.queenType || 'standard';
      setMapSize(chosenSize);
      setMapLayout(chosenLayout);
      setQueenType(chosenQueen);
      setGameState('playing');
      initEngine(false, {
        gameMode: options.gameMode,
        playerTeam: options.playerTeam || 'red',
        roomId: options.roomId,
        flagScoreLimit: options.roomConfig?.flagScoreLimit || 3,
        pseudo: options.pseudo,
        mapSize: chosenSize,
        mapLayout: chosenLayout,
        queenType: chosenQueen,
      });
    },
    [initEngine, mapSize, mapLayout]
  );

  const handleContinueEndless = useCallback(() => {
    setIsEndless(true);
    setGameState('playing');
    engineRef.current?.enableEndlessMode();
    engineRef.current?.start();
  }, []);

  // Autostart effect
  useEffect(() => {
    if (gameState === 'playing' && !engineRef.current) {
      initEngine();
    }
  }, [gameState, initEngine]);

  // Pause / Resume handlers
  const handlePause = useCallback(() => {
    if (gameState === 'playing') {
      engineRef.current?.setPaused(true);
      setGameState('paused');
    }
  }, [gameState]);

  const handleResume = useCallback(() => {
    if (gameState === 'paused') {
      engineRef.current?.setPaused(false);
      setGameState('playing');
    }
  }, [gameState]);

  const handleRestart = useCallback(() => {
    setGameState('playing');
    initEngine();
  }, [initEngine]);

  // Dispose WebGL renderer cleanly on unmount
  useEffect(() => {
    return () => {
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
    };
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.dispose();
    engineRef.current = null;
    setGameState('title');
  }, []);

  // Keyboard navigation: Escape (Cancel -> Close Modals -> Pause), Pause/F10 (Pause), T (Evolution), ?/F9 (Controls)
  // Note: KeyP (Patrol), KeyH (Hold Position), and KeyM (Move/Disengage) are reserved for StarCraft-style unit controls in AntColonyEngine!
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }

      if (isUpdateBlocked) {
        return;
      }

      if (gameState === 'title') {
        if (!isLobbyOpen && (e.code === 'Space' || e.code === 'Enter')) {
          e.preventDefault();
          handleStartGame();
        }
      } else if (gameState === 'playing') {
        if (e.code === 'Escape') {
          e.preventDefault();
          if (isEvolutionOpen) {
            setIsEvolutionOpen(false);
          } else if (showControlsHelp) {
            setShowControlsHelp(false);
          } else if (engineRef.current?.cancelBuildMode()) {
            // Cancelled active build placement or tactical command cursor instead of pausing
          } else {
            handlePause();
          }
        } else if (e.code === 'Pause' || e.code === 'F10') {
          e.preventDefault();
          handlePause();
        } else if (e.code === 'KeyT') {
          e.preventDefault();
          setShowControlsHelp(false);
          setIsEvolutionOpen((prev) => !prev);
        } else if (e.key === '?' || e.code === 'F9') {
          e.preventDefault();
          setIsEvolutionOpen(false);
          setShowControlsHelp((prev) => !prev);
        }
      } else if (gameState === 'paused') {
        if (e.code === 'Escape' || e.code === 'Pause' || e.code === 'F10') {
          e.preventDefault();
          handleResume();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [gameState, isLobbyOpen, isEvolutionOpen, showControlsHelp, isUpdateBlocked, handleStartGame, handlePause, handleResume]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-neutral-950 font-sans">
      {/* Simulation 3D WebGL + 2D Tactical Overlay Canvas Mount - isolated outside React HUD state */}
      <div className="absolute inset-0 z-0">
        <div
          ref={webglContainerRef}
          className="absolute inset-0 z-0 w-full h-full pointer-events-none"
        />
        <canvas
          ref={canvasRef}
          data-testid="ant-colony-canvas"
          className="absolute inset-0 z-10 w-full h-full block cursor-default"
        />
      </div>

      {/* Title Screen Overlay */}
      {gameState === 'title' && (
        <TitleScreen
          onStartGame={handleStartGame}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onOpenLobby={() => setIsLobbyOpen(true)}
        />
      )}

      {/* Multiplayer P2P Lobby Modal */}
      {isLobbyOpen && (
        <MultiplayerLobby
          onStartGame={handleStartFromLobby}
          onClose={() => setIsLobbyOpen(false)}
          onSoloStart={() => {
            setIsLobbyOpen(false);
            handleStartGame(false);
          }}
        />
      )}

      {/* In-Game RTS HUD */}
      {(gameState === 'playing' || gameState === 'paused') && (
        <HUD
          engine={engineRef.current}
          resources={resources}
          wave={wave}
          selectedAnts={selectedAnts}
          selectedBuilding={selectedBuilding}
          upgrades={upgrades}
          queenHp={queenHp}
          maxQueenHp={maxQueenHp}
          queenEnergy={queenEnergy}
          maxQueenEnergy={maxQueenEnergy}
          stealthHarvesterCount={stealthHarvesterCount}
          passiveHarvesterCount={passiveHarvesterCount}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onPause={handlePause}
          onOpenEvolution={(tab?: UpgradeCategory | 'all') => {
            setShowControlsHelp(false);
            if (tab) setEvolutionTab(tab);
            setIsEvolutionOpen(true);
          }}
          showControlsHelp={showControlsHelp}
          onToggleControlsHelp={() => {
            setIsEvolutionOpen(false);
            setShowControlsHelp((prev) => !prev);
          }}
          gameMode={gameMode}
          playerTeam={playerTeam}
          ctfScores={ctfScores}
          flagCarrierTeam={flagCarrierTeam}
          pvpQueens={pvpQueens}
          queenType={queenType}
          commandCursor={commandCursor}
          pendingBuildsCount={pendingBuildsCount}
          controlGroups={controlGroups}
        />
      )}

      {/* Evolution Modal */}
      {isEvolutionOpen && (
        <EvolutionModal
          engine={engineRef.current}
          upgrades={upgrades}
          resources={resources}
          initialTab={evolutionTab}
          queenType={queenType}
          onClose={() => setIsEvolutionOpen(false)}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'paused' && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Game Over Modal */}
      {gameState === 'gameover' && (
        <GameOverModal
          stats={finalStats}
          onTryAgain={handleRestart}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Victory Modal */}
      {gameState === 'victory' && (
        <VictoryModal
          stats={finalStats}
          onPlayAgain={handleRestart}
          onReturnTitle={handleReturnTitle}
          onContinueEndless={handleContinueEndless}
        />
      )}

      {/* Mandatory Windows Desktop Auto-Update Gate (invisible in web browser) */}
      <MandatoryUpdateOverlay onBlockingChange={setIsUpdateBlocked} />
    </div>
  );
}
