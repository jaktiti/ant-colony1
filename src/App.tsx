/**
 * Ant Colony - StarCraft II Arcade Sim
 * Main App Container & State Machine Handshake
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TitleScreen } from './components/TitleScreen';
import { HUD, CommandSubmenu } from './components/HUD';
import { PauseModal } from './components/PauseModal';
import { GameOverModal } from './components/GameOverModal';
import { VictoryModal } from './components/VictoryModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { MandatoryUpdateOverlay } from './components/MandatoryUpdateOverlay';
import { SettingsModal } from './components/SettingsModal';
import { ReleaseNotesModal } from './components/ReleaseNotesModal';
import { FirebaseErrorBoundary, FirebaseProvider } from './firebase/FirebaseContext';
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
  ResearchQueueItem,
} from './game/types';
import { createDefaultUpgrades, STARTING_FOOD, QUEEN_MAX_ENERGY } from './game/rules';
import {
  GameSettings,
  applyDisplaySettingsToHost,
  loadSettings,
  saveSettings,
} from './game/settings';
import {
  getEffectiveSoloPseudo,
  loadSavedPseudo,
  savePseudo,
} from './game/playerProfile';
import {
  CHANGELOG_ENTRIES,
  getReleaseNoteForVersion,
  loadLastSeenChangelogVersion,
  saveLastSeenChangelogVersion,
  shouldShowReleaseNotesOnStartup,
} from './game/changelog';
import { getBuildMeta } from './game/desktopUpdater';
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

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const settingsRef = useRef<GameSettings>(settings);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [commandSubmenu, setCommandSubmenu] = useState<CommandSubmenu>('root');
  const [showControlsHelp, setShowControlsHelp] = useState<boolean>(false);
  const [isUpdateBlocked, setIsUpdateBlocked] = useState<boolean>(false);
  const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    const { version } = getBuildMeta();
    return shouldShowReleaseNotesOnStartup({
      currentVersion: version,
      lastSeenVersion: loadLastSeenChangelogVersion(),
      entries: CHANGELOG_ENTRIES,
      isAutostart: params.get('autostart') === '1',
      isLobbyDeepLink: Boolean(params.get('room') || params.get('join')),
    });
  });
  const isMuted = settings.muted;

  const handleCloseReleaseNotes = useCallback(() => {
    const { version } = getBuildMeta();
    const activeNote = getReleaseNoteForVersion(version, CHANGELOG_ENTRIES);
    if (activeNote) {
      saveLastSeenChangelogVersion(activeNote.version);
    }
    setIsReleaseNotesOpen(false);
  }, []);

  // Throttled UI state synced from simulation engine
  const [resources, setResources] = useState<ColonyResources>({
    food: STARTING_FOOD,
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
  const [upgrades, setUpgrades] = useState<UpgradesState>(() => createDefaultUpgrades());
  const [queenResearchQueue, setQueenResearchQueue] = useState<ResearchQueueItem[]>([]);

  const [queenHp, setQueenHp] = useState<number>(800);
  const [maxQueenHp, setMaxQueenHp] = useState<number>(800);
  const [queenEnergy, setQueenEnergy] = useState<number>(QUEEN_MAX_ENERGY);
  const [maxQueenEnergy, setMaxQueenEnergy] = useState<number>(QUEEN_MAX_ENERGY);
  const [queenMiningMode, setQueenMiningMode] = useState<boolean>(true);
  const [stealthHarvesterCount, setStealthHarvesterCount] = useState<number>(0);
  const [passiveHarvesterCount, setPassiveHarvesterCount] = useState<number>(0);
  const [commandCursor, setCommandCursor] = useState<'attack_move' | 'patrol' | 'move' | 'break_wall' | null>(null);
  const [supportLinkSourceId, setSupportLinkSourceId] = useState<string | null>(null);
  const [rallyPointSourceId, setRallyPointSourceId] = useState<string | null>(null);
  const [rallyPlacementMode, setRallyPlacementMode] = useState<'rally' | 'patrol' | null>(null);
  const [patrolDraftCount, setPatrolDraftCount] = useState<number>(0);
  const [storageDepotCount, setStorageDepotCount] = useState<number>(0);
  const [harvesterCount, setHarvesterCount] = useState<number>(0);
  const [harvesterBuiltCount, setHarvesterBuiltCount] = useState<number>(0);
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
  const [playerPseudo, setPlayerPseudo] = useState<string>(() => loadSavedPseudo());
  const handleChangePseudo = useCallback((next: string) => {
    const cleaned = savePseudo(next);
    setPlayerPseudo(cleaned);
  }, []);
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

  // Keep ref and audio system synced with persisted settings
  useEffect(() => {
    settingsRef.current = settings;
    sound.setMasterVolume(settings.masterVolume);
    sound.setMuted(settings.muted);
  }, [settings]);

  const handleUpdateSettings = useCallback(
    (next: GameSettings, meta?: { displayChanged?: boolean; syncFogOfWar?: boolean }) => {
      setSettings(next);
      settingsRef.current = next;
      saveSettings(next);
      sound.setMasterVolume(next.masterVolume);
      sound.setMuted(next.muted);
      if (meta?.displayChanged) {
        void applyDisplaySettingsToHost(next.displayMode, next.resolution);
      }
      if (engineRef.current) {
        engineRef.current.applySettings(next, { syncFogOfWar: meta?.syncFogOfWar });
      }
    },
    []
  );

  // Sound mute sync (persists to settings)
  const toggleMute = useCallback(() => {
    const nextMuted = !settingsRef.current.muted;
    handleUpdateSettings({
      ...settingsRef.current,
      muted: nextMuted,
    });
  }, [handleUpdateSettings]);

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
      const pseudo = opts?.pseudo ?? getEffectiveSoloPseudo(playerPseudo);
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
            if (data.queenMiningMode !== undefined) setQueenMiningMode(data.queenMiningMode);
            if (data.commandCursor !== undefined) setCommandCursor(data.commandCursor);
            if (data.supportLinkSourceId !== undefined) setSupportLinkSourceId(data.supportLinkSourceId);
            if (data.rallyPointSourceId !== undefined) setRallyPointSourceId(data.rallyPointSourceId);
            if (data.rallyPlacementMode !== undefined) setRallyPlacementMode(data.rallyPlacementMode);
            if (data.patrolDraftCount !== undefined) setPatrolDraftCount(data.patrolDraftCount);
            if (data.storageDepotCount !== undefined) setStorageDepotCount(data.storageDepotCount);
            if (data.harvesterCount !== undefined) setHarvesterCount(data.harvesterCount);
            if (data.harvesterBuiltCount !== undefined) setHarvesterBuiltCount(data.harvesterBuiltCount);
            if (data.pendingBuildsCount !== undefined) setPendingBuildsCount(data.pendingBuildsCount);
            if (data.controlGroups) setControlGroups(data.controlGroups);
            if (data.queenResearchQueue) setQueenResearchQueue(data.queenResearchQueue);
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
      engine.applySettings(settingsRef.current, { syncFogOfWar: true });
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
      if (options.pseudo) handleChangePseudo(options.pseudo);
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

      if (isReleaseNotesOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          handleCloseReleaseNotes();
        }
        return;
      }

      if (isSettingsOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setIsSettingsOpen(false);
        }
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
          if (showControlsHelp) {
            setShowControlsHelp(false);
          } else if (engineRef.current?.cancelBuildMode()) {
            // Cancelled active build placement or tactical command cursor instead of pausing
          } else if (commandSubmenu !== 'root') {
            setCommandSubmenu('root');
          } else {
            handlePause();
          }
        } else if (e.code === 'Pause' || e.code === 'F10') {
          e.preventDefault();
          handlePause();
        } else if (e.key === '?' || e.code === 'F9') {
          e.preventDefault();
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
  }, [
    gameState,
    isLobbyOpen,
    isSettingsOpen,
    isReleaseNotesOpen,
    commandSubmenu,
    showControlsHelp,
    isUpdateBlocked,
    handleStartGame,
    handlePause,
    handleResume,
    handleCloseReleaseNotes,
  ]);

  return (
    <FirebaseErrorBoundary>
      <FirebaseProvider pseudo={playerPseudo} onSyncLocalPseudo={handleChangePseudo}>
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
          className="absolute inset-0 z-10 w-full h-full block touch-none"
        />
      </div>

      {/* Title Screen Overlay */}
      {gameState === 'title' && (
        <TitleScreen
          onStartGame={handleStartGame}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenReleaseNotes={() => setIsReleaseNotesOpen(true)}
          onOpenLobby={() => setIsLobbyOpen(true)}
          pseudo={playerPseudo}
          onChangePseudo={handleChangePseudo}
        />
      )}

      {/* Multiplayer P2P Lobby Modal */}
      {isLobbyOpen && (
        <MultiplayerLobby
          pseudo={playerPseudo}
          onChangePseudo={handleChangePseudo}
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
          queenResearchQueue={queenResearchQueue}
          commandSubmenu={commandSubmenu}
          onChangeCommandSubmenu={setCommandSubmenu}
          queenHp={queenHp}
          maxQueenHp={maxQueenHp}
          queenEnergy={queenEnergy}
          maxQueenEnergy={maxQueenEnergy}
          stealthHarvesterCount={stealthHarvesterCount}
          passiveHarvesterCount={passiveHarvesterCount}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          onPause={handlePause}
          showControlsHelp={showControlsHelp}
          onToggleControlsHelp={() => {
            setShowControlsHelp((prev) => !prev);
          }}
          gameMode={gameMode}
          playerTeam={playerTeam}
          ctfScores={ctfScores}
          flagCarrierTeam={flagCarrierTeam}
          pvpQueens={pvpQueens}
          queenType={queenType}
          queenMiningMode={queenMiningMode}
          commandCursor={commandCursor}
          supportLinkSourceId={supportLinkSourceId}
          rallyPointSourceId={rallyPointSourceId}
          rallyPlacementMode={rallyPlacementMode}
          patrolDraftCount={patrolDraftCount}
          storageDepotCount={storageDepotCount}
          harvesterCount={harvesterCount}
          harvesterBuiltCount={harvesterBuiltCount}
          pendingBuildsCount={pendingBuildsCount}
          controlGroups={controlGroups}
          keybinds={settings.keybinds}
          cameraPresetSetting={settings.cameraPreset}
          fogOfWarDefault={settings.fogOfWarDefault}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'paused' && (
        <PauseModal
          onResume={handleResume}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onRestart={handleRestart}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Global Settings Modal (accessible from Title Screen & Pause Menu) */}
      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleUpdateSettings}
          onClose={() => setIsSettingsOpen(false)}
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

      {/* Startup & On-Demand Release Notes Modal */}
      {isReleaseNotesOpen && !isUpdateBlocked && (
        <ReleaseNotesModal
          entries={CHANGELOG_ENTRIES}
          initialVersion={getBuildMeta().version}
          onClose={handleCloseReleaseNotes}
        />
      )}

      {/* Mandatory Windows Desktop Auto-Update Gate (invisible in web browser) */}
      <MandatoryUpdateOverlay onBlockingChange={setIsUpdateBlocked} />
    </div>
      </FirebaseProvider>
    </FirebaseErrorBoundary>
  );
}
