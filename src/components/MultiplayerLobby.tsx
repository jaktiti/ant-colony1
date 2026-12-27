/**
 * Ant Colony - StarCraft II Arcade Sim
 * Multiplayer P2P / WebSocket Lobby Component
 * Configure: Attack Waves (Coop), PvP (Colony Wars), Capture The Flag (CTF)
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Swords,
  Flag,
  Waves,
  Shield,
  Crown,
  Play,
  Send,
  Copy,
  Check,
  ArrowLeft,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  User,
  Radio,
  Flame,
  Link,
  Globe,
  Share2,
  RefreshCw,
} from 'lucide-react';
import {
  multiplayer,
  RoomData,
  RoomSummary,
  GameMode,
  NetworkStats,
  normalizeRoomCode,
  validateMultiplayerStart,
} from '../game/multiplayer';
import { MAX_PSEUDO_LENGTH, validatePseudo } from '../game/playerProfile';
import { QueenType } from '../game/types';
import { FantasyButton } from './FantasyButton';

interface MultiplayerLobbyProps {
  pseudo: string;
  onChangePseudo: (next: string) => void;
  onStartGame: (options: {
    gameMode: GameMode;
    isMultiplayer: boolean;
    roomId?: string;
    roomConfig?: any;
    playerTeam?: 'red' | 'blue' | 'green' | 'purple';
    queenType?: QueenType;
    pseudo: string;
  }) => void;
  onClose: () => void;
  onSoloStart: () => void;
}

const TEAM_NAMES: Record<string, string> = {
  red: 'Colonie Rouge (Ouest)',
  blue: 'Colonie Bleue (Est)',
  green: 'Colonie Verte (Nord)',
  purple: 'Colonie Violette (Sud)',
};

const TEAM_BG: Record<string, string> = {
  red: 'bg-red-950/80 border-red-600 text-red-200',
  blue: 'bg-blue-950/80 border-blue-600 text-blue-200',
  green: 'bg-emerald-950/80 border-emerald-600 text-emerald-200',
  purple: 'bg-purple-950/80 border-purple-600 text-purple-200',
};

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  pseudo,
  onChangePseudo,
  onStartGame,
  onClose,
  onSoloStart,
}) => {
  const [activeTab, setActiveTab] = useState<'browse' | 'create'>('browse');
  const [currentRoom, setCurrentRoom] = useState<RoomData | null>(multiplayer.currentRoom);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>(multiplayer.availableRooms);
  const [isConnected, setIsConnected] = useState<boolean>(
    multiplayer.isConnected || multiplayer.p2pConnected || multiplayer.transportType === 'p2p_ready'
  );
  const [transportType, setTransportType] = useState<string>(multiplayer.transportType);
  const [netStats, setNetStats] = useState<NetworkStats>(() => multiplayer.getNetworkStats());
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const autoJoinedRef = useRef<boolean>(false);

  // Create Room Form State
  const [createRoomName, setCreateRoomName] = useState<string>('');
  const [createMode, setCreateMode] = useState<GameMode>('waves');
  const [createWaveLimit, setCreateWaveLimit] = useState<number>(10);
  const [createFlagScore, setCreateFlagScore] = useState<number>(3);

  // Chat input
  const [chatInput, setChatInput] = useState<string>('');
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  const handlePseudoChange = (val: string) => {
    onChangePseudo(val);
    const check = validatePseudo(val);
    if (check.valid && currentRoom) {
      multiplayer.updatePseudo(check.cleaned);
    }
  };

  // Check URL query parameters for auto-join (?room=CODE or ?join=CODE)
  useEffect(() => {
    if (typeof window === 'undefined' || autoJoinedRef.current || currentRoom) return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room') || params.get('join');
    if (roomParam) {
      const code = normalizeRoomCode(roomParam);
      if (!code) return;
      autoJoinedRef.current = true;
      setJoinCodeInput(code);
      const effectivePseudo =
        validatePseudo(pseudo).valid
          ? validatePseudo(pseudo).cleaned
          : `Fourmi-${Math.floor(100 + Math.random() * 900)}`;
      if (!validatePseudo(pseudo).valid) {
        onChangePseudo(effectivePseudo);
      }
      multiplayer.joinRoom(code, effectivePseudo);
    }
  }, [pseudo, currentRoom, onChangePseudo]);

  useEffect(() => {
    // Multiplayer Client event bindings
    const unbindConn = multiplayer.on('connection_changed', (connected: boolean) => {
      setIsConnected(connected);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindNet = multiplayer.on('network_stats', (stats: NetworkStats) => {
      setNetStats(stats);
      setTransportType(stats.transport);
      setIsConnected(stats.quality !== 'offline');
    });

    const unbindRooms = multiplayer.on('rooms_updated', (rooms: RoomSummary[]) => {
      setAvailableRooms(rooms);
    });

    const unbindJoined = multiplayer.on('room_joined', (data: { room: RoomData }) => {
      setCurrentRoom(data.room);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
      setErrorMessage(null);
    });

    const unbindUpdated = multiplayer.on('room_updated', (room: RoomData) => {
      setCurrentRoom({ ...room });
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindLeft = multiplayer.on('room_left', () => {
      setCurrentRoom(null);
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    });

    const unbindChat = multiplayer.on('chat_message', () => {
      if (multiplayer.currentRoom) {
        setCurrentRoom({ ...multiplayer.currentRoom });
      }
    });

    const unbindError = multiplayer.on('error', (msg: string) => {
      setErrorMessage(msg);
      setTimeout(() => setErrorMessage(null), 4500);
    });

    const unbindGameStarted = multiplayer.on('game_started', (room: RoomData) => {
      const myPlayer = room.players.find((p) => p.id === multiplayer.myPlayerId);
      onStartGame({
        gameMode: room.config.mode,
        isMultiplayer: true,
        roomId: room.id,
        roomConfig: room.config,
        playerTeam: myPlayer?.team || 'red',
        queenType: myPlayer?.queenType || 'standard',
        pseudo,
      });
    });

    // Refresh rooms every 4s
    multiplayer.getRooms();
    const interval = setInterval(() => {
      multiplayer.getRooms();
      setTransportType(multiplayer.transportType);
      setNetStats(multiplayer.getNetworkStats());
    }, 4000);

    return () => {
      unbindConn();
      unbindNet();
      unbindRooms();
      unbindJoined();
      unbindUpdated();
      unbindLeft();
      unbindChat();
      unbindError();
      unbindGameStarted();
      clearInterval(interval);
    };
  }, [onStartGame, pseudo]);

  // Scroll only the chat container to bottom without shifting the outer modal scroll position
  useEffect(() => {
    const el = chatContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [currentRoom?.chat]);

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      setErrorMessage(check.error || 'Veuillez choisir un pseudo valide.');
      return;
    }
    const rName = createRoomName.trim() || `Colonie de ${check.cleaned}`;
    multiplayer.createRoom(check.cleaned, rName, createMode, createWaveLimit, createFlagScore);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validatePseudo(pseudo);
    if (!check.valid) {
      setErrorMessage(check.error || 'Veuillez choisir un pseudo valide.');
      return;
    }
    const cleanCode = normalizeRoomCode(joinCodeInput);
    if (!cleanCode) return;
    multiplayer.joinRoom(cleanCode, check.cleaned);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    multiplayer.sendChat(chatInput);
    setChatInput('');
  };

  const copyRoomCode = () => {
    if (currentRoom) {
      navigator.clipboard?.writeText(currentRoom.id).then(() => {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      });
    }
  };

  const copyShareLink = () => {
    if (currentRoom && typeof window !== 'undefined') {
      const shareUrl = `${window.location.origin}${window.location.pathname}?room=${currentRoom.id}`;
      navigator.clipboard?.writeText(shareUrl).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 3000);
      });
    }
  };

  const myPlayer = currentRoom?.players.find((p) => p.id === multiplayer.myPlayerId);
  const isHost = myPlayer?.isHost ?? false;
  const startValidation = validateMultiplayerStart(currentRoom);
  const canShareWebLink = netStats.canBrowsePublicRooms;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 font-sans text-stone-100 animate-fadeIn">
      <div className="df-panel relative w-full max-w-4xl rounded-xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* ======================================================== */}
        {/* 1. LOBBY TOP BAR                                         */}
        {/* ======================================================== */}
        <div className="df-hud-header flex justify-between items-center px-4 py-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 rounded-md bg-gradient-to-b from-amber-950/90 to-[#140d09] border border-amber-500/60 shadow-[inset_0_1px_0_rgba(255,222,150,0.3)] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-[0.14em] uppercase text-amber-200 truncate">
                Salon Multijoueur Peer-to-Peer
              </h2>
              <p className="text-[10px] sm:text-[11px] text-stone-400 font-mono truncate">
                Connectez-vous avec vos amis, choisissez votre colonie et lancez la guerre des terriers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Worldwide P2P Connection Status & Ping Indicator */}
            <div
              data-testid="mp-network-status"
              className={`df-kbd flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-mono ${
                transportType === 'reconnecting' || transportType === 'connecting'
                  ? 'text-amber-300 border-amber-500/70'
                  : transportType === 'webrtc'
                  ? 'text-emerald-300 border-emerald-500/70'
                  : transportType === 'p2p_ready' || transportType === 'websocket' || isConnected
                  ? 'text-sky-300 border-sky-500/60'
                  : 'text-rose-300 border-rose-500/70'
              }`}
              title={
                transportType === 'webrtc'
                  ? `Connecté en P2P WebRTC (${netStats.usingTurn ? 'Relais TURN anti-NAT' : 'STUN Direct'})`
                  : netStats.phase === 'ice_relay'
                  ? 'Passage automatique sur relais TURN anti-NAT...'
                  : transportType === 'reconnecting'
                  ? `Tentative de reconnexion P2P #${netStats.reconnectAttempt}...`
                  : 'Réseau P2P prêt (STUN + relais TURN automatique)'
              }
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">
                {netStats.phase === 'ice_relay'
                  ? 'Relais TURN...'
                  : transportType === 'connecting'
                  ? 'Connexion P2P...'
                  : transportType === 'reconnecting'
                  ? `Reconnexion (#${netStats.reconnectAttempt})...`
                  : transportType === 'webrtc'
                  ? `${netStats.usingTurn ? 'P2P TURN' : 'P2P Direct'}${netStats.latencyMs !== null && netStats.latencyMs > 0 ? ` · ${netStats.latencyMs}ms` : ''}`
                  : transportType === 'p2p_ready' || isConnected
                  ? 'P2P Prêt'
                  : 'Hors Ligne'}
              </span>
            </div>

            {(transportType === 'disconnected' || transportType === 'reconnecting' || netStats.phase === 'error') && (
              <button
                type="button"
                onClick={() => multiplayer.reconnectNow()}
                className="df-hud-btn df-hud-btn-gold px-2.5 py-1 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                title="Forcer une reconnexion P2P immédiate"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnecter</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="df-btn-icon p-2 cursor-pointer"
              title="Fermer"
              aria-label="Fermer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Pseudo Configuration Banner (Synced with Title Screen) */}
        <div className="px-4 py-2.5 bg-[#120d0a] border-b border-amber-900/40 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-amber-300" />
            <label
              htmlFor="lobby-pseudo-input"
              className="font-display text-[11px] text-amber-200/85 font-bold uppercase tracking-wider"
            >
              Pseudo public :
            </label>
            <input
              id="lobby-pseudo-input"
              data-testid="lobby-pseudo-input"
              type="text"
              value={pseudo}
              onChange={(e) => handlePseudoChange(e.target.value)}
              placeholder="Pseudo de joueur"
              maxLength={MAX_PSEUDO_LENGTH}
              className="bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1 text-amber-200 font-bold text-xs focus:outline-none focus:border-amber-400 shadow-inner"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-stone-500 text-[11px]">Pas d'amis en ligne ?</span>
            <button
              onClick={onSoloStart}
              className="df-hud-btn px-3 py-1 text-amber-200 text-xs font-display font-bold tracking-wider uppercase cursor-pointer"
            >
              Partie Solo
            </button>
          </div>
        </div>

        {/* Error notification */}
        {errorMessage && (
          <div className="bg-rose-950/90 border-b border-rose-500/70 px-4 py-1.5 text-xs font-mono text-rose-100 text-center">
            {errorMessage}
          </div>
        )}

        {/* ======================================================== */}
        {/* 2. MAIN BODY: EITHER INSIDE ROOM OR ROOM BROWSER         */}
        {/* ======================================================== */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {currentRoom ? (
            /* ====================================================== */
            /* 2A. INSIDE ROOM LOBBY                                  */
            /* ====================================================== */
            <div className="flex flex-col gap-4 font-mono">
              {/* Room Banner & Mode Information */}
              <div className="df-option p-3.5 sm:p-4 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-bold tracking-wider text-amber-200">
                      {currentRoom.name}
                    </h3>
                    <span className="df-kbd px-2 py-0.5 rounded text-[10px] font-bold">
                      {currentRoom.players.length}/4 Joueurs
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                    <span className="text-stone-400">Code salon :</span>
                    <button
                      type="button"
                      data-testid="mp-copy-room-code"
                      onClick={copyRoomCode}
                      className="df-hud-btn df-hud-btn-gold px-3 py-1 text-amber-100 font-bold tracking-[0.16em] flex items-center gap-1.5 cursor-pointer"
                      title="Copier le code court pour inviter un ami"
                    >
                      <span>{currentRoom.id}</span>
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    {copiedCode && <span className="text-emerald-400 text-[10px]">Code copié !</span>}

                    {canShareWebLink && (
                      <>
                        <button
                          type="button"
                          onClick={copyShareLink}
                          className="df-hud-btn px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 cursor-pointer text-amber-200"
                          title="Copier le lien direct d'invitation web"
                        >
                          <Link className="w-3 h-3 text-amber-200" />
                          <span>{copiedLink ? 'Lien copié !' : 'Copier le lien'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Mode Selector for Host / Display for joined */}
                <div className="flex flex-col items-end gap-1.5">
                  <span className="text-[10px] text-stone-400 uppercase tracking-wider">
                    Mode configuré {isHost && '(Vous êtes hôte)'} :
                  </span>

                  {isHost ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'waves' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'waves' ? 'df-hud-btn-gold' : 'text-stone-300'
                        }`}
                      >
                        <Waves className="w-3.5 h-3.5" />
                        <span>Vagues</span>
                      </button>

                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'pvp' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'pvp' ? 'df-hud-btn-crimson' : 'text-stone-300'
                        }`}
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>PvP</span>
                      </button>

                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'ctf' })}
                        className={`df-hud-btn px-2.5 py-1 text-xs flex items-center gap-1 font-bold cursor-pointer ${
                          currentRoom.config.mode === 'ctf' ? 'df-hud-btn-sky' : 'text-stone-300'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Drapeau</span>
                      </button>
                    </div>
                  ) : (
                    <div className="df-kbd px-3 py-1 rounded text-amber-200 font-bold text-xs flex items-center gap-1.5">
                      {currentRoom.config.mode === 'waves' ? (
                        <>
                          <Waves className="w-4 h-4 text-amber-400" />
                          <span>Vagues d'Attaques (Coop)</span>
                        </>
                      ) : currentRoom.config.mode === 'pvp' ? (
                        <>
                          <Swords className="w-4 h-4 text-rose-400" />
                          <span>Match à Mort (PvP)</span>
                        </>
                      ) : (
                        <>
                          <Flag className="w-4 h-4 text-sky-400" />
                          <span>Capture de Drapeau (CTF)</span>
                        </>
                      )}
                    </div>
                  )}

                  {/* Mode-specific sub-options */}
                  {isHost && currentRoom.config.mode === 'waves' && (
                    <div className="flex items-center gap-1 text-[11px] text-stone-400 mt-1">
                      <span>Vagues :</span>
                      {[10, 20, 999].map((w) => (
                        <button
                          key={w}
                          onClick={() => multiplayer.updateConfig({ waveLimit: w })}
                          className={`df-hud-btn px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.waveLimit === w ? 'df-hud-btn-gold' : 'text-stone-300'
                          }`}
                        >
                          {w === 999 ? 'Infini' : `${w} vagues`}
                        </button>
                      ))}
                    </div>
                  )}

                  {isHost && currentRoom.config.mode === 'ctf' && (
                    <div className="flex items-center gap-1 text-[11px] text-stone-400 mt-1">
                      <span>Points pour gagner :</span>
                      {[3, 5, 7].map((score) => (
                        <button
                          key={score}
                          onClick={() => multiplayer.updateConfig({ flagScoreLimit: score })}
                          className={`df-hud-btn px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.flagScoreLimit === score ? 'df-hud-btn-sky' : 'text-stone-300'
                          }`}
                        >
                          {score} reliques
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Mode Rule Box */}
              <div className="df-option p-3 text-xs text-stone-300 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <span className="font-display font-bold tracking-wider uppercase text-amber-200 block text-[11px]">
                    {currentRoom.config.mode === 'waves'
                      ? 'Mode Vagues Coopératives'
                      : currentRoom.config.mode === 'pvp'
                      ? 'Mode Match à Mort (PvP)'
                      : 'Mode Capture de Drapeau (CTF)'}
                  </span>
                  <p className="text-[11px] text-stone-400 mt-0.5 leading-relaxed">
                    {currentRoom.config.mode === 'waves'
                      ? 'Rejoignez vos forces dans le terrier pour miner, récolter et défendre la Reine contre les vagues souterraines et les boss toutes les 5 vagues.'
                      : currentRoom.config.mode === 'pvp'
                      ? 'Chaque joueur commence dans son propre terrier avec sa Reine. Récoltez en zone neutre, posez vos casernes de combat et détruisez les Reines adverses !'
                      : 'La Relique de Nectar Royal apparaît au centre. Seules vos unités de combat (Soldats, Cracheuses, Titans) peuvent la porter et doivent la ramener à votre Reine pour marquer !'}
                  </p>
                </div>
              </div>

              {/* Worldwide P2P Direct Connect Helper Card */}
              <div className="df-option border-emerald-700/55 p-3 text-xs flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-emerald-950/70 border border-emerald-500/45 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-emerald-300" />
                  </div>
                  <div>
                    <span className="font-bold text-emerald-200 block text-[11px] sm:text-xs">
                      P2P direct + bascule relais TURN automatique (PC Windows, Android & Web) :
                    </span>
                    <p className="text-[10px] sm:text-[11px] text-emerald-200/75 mt-0.5">
                      Donnez le code <strong className="tracking-wider text-amber-200">{currentRoom.id}</strong> à vos amis (box différentes ou 4G/5G supportées).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={canShareWebLink ? copyShareLink : copyRoomCode}
                  className="df-hud-btn df-hud-btn-emerald px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-200" />
                  <span>
                    {canShareWebLink
                      ? copiedLink
                        ? 'Lien copié !'
                        : 'Partager le lien'
                      : copiedCode
                      ? 'Code copié !'
                      : 'Copier le code'}
                  </span>
                </button>
              </div>

              {/* Player Slots Grid & Room Chat in Two Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Player Slots */}
                <div className="flex flex-col gap-2">
                  <span className="font-display text-xs text-amber-200/85 font-bold uppercase tracking-[0.14em] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-300" />
                    Fourmis dans la partie ({currentRoom.players.length}/4)
                  </span>

                  <div className="flex flex-col gap-2">
                    {currentRoom.players.map((p) => {
                      const isMe = p.id === multiplayer.myPlayerId;
                      const currentQueen: QueenType = p.queenType || 'standard';
                      return (
                        <div
                          key={p.id}
                          data-testid={`player-card-${p.id}`}
                          className={`p-3 rounded-lg border flex flex-col gap-2.5 shadow ${
                            TEAM_BG[p.team] || 'bg-[#16100c] border-amber-900/50'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded bg-[#0c0806] border border-amber-800/55 flex items-center justify-center shrink-0">
                                {currentQueen === 'fire' ? (
                                  <Flame className="w-4 h-4 text-orange-400" />
                                ) : (
                                  <Crown className="w-4 h-4 text-amber-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-sm text-stone-100 truncate">{p.pseudo}</span>
                                  {p.isHost && (
                                    <span className="df-kbd px-1.5 py-0.2 text-amber-300 rounded text-[9px] font-bold flex items-center gap-0.5">
                                      <Crown className="w-2.5 h-2.5" /> HÔTE
                                    </span>
                                  )}
                                  {isMe && (
                                    <span className="df-kbd px-1.5 py-0.2 text-emerald-300 rounded text-[9px] font-bold">
                                      VOUS
                                    </span>
                                  )}
                                  {typeof p.pingMs === 'number' && p.pingMs > 0 && (
                                    <span className="df-kbd px-1.5 py-0.2 text-emerald-300 rounded text-[9px] font-mono tabular-nums">
                                      {p.pingMs}ms
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] opacity-80 block">{TEAM_NAMES[p.team]}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {/* Team Switcher for current player */}
                              {isMe && currentRoom.config.mode !== 'waves' && (
                                <select
                                  aria-label="Choisir votre équipe"
                                  value={p.team}
                                  onChange={(e) => multiplayer.setTeam(e.target.value as any)}
                                  className="bg-[#0b0806] border border-amber-800/60 rounded px-2 py-1 text-[11px] text-amber-200 font-bold focus:outline-none"
                                >
                                  <option value="red">Rouge</option>
                                  <option value="blue">Bleu</option>
                                  <option value="green">Vert</option>
                                  <option value="purple">Violet</option>
                                </select>
                              )}

                              {/* Ready badge */}
                              <span
                                className={`df-kbd px-2 py-1 rounded text-xs font-bold ${
                                  p.isReady ? 'text-emerald-300 border-emerald-500/60' : 'text-stone-400'
                                }`}
                              >
                                {p.isReady ? 'Prêt' : 'En attente'}
                              </span>
                            </div>
                          </div>

                          {/* Queen Selection directly on Player Card */}
                          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] uppercase tracking-wider text-stone-300/80 font-bold flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-300" />
                              Reine :
                            </span>

                            {isMe ? (
                              <div className="flex items-center gap-1.5 flex-1 justify-end" role="group" aria-label="Choix de la Reine">
                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'standard'}
                                  onClick={() => multiplayer.setQueenType('standard')}
                                  className={`df-hud-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    currentQueen === 'standard' ? 'df-hud-btn-gold' : 'text-stone-300'
                                  }`}
                                  title="Reine Standard : Titans CaC blindés et acide classique"
                                >
                                  <Crown className="w-3 h-3" />
                                  <span>Standard</span>
                                </button>

                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'fire'}
                                  onClick={() => multiplayer.setQueenType('fire')}
                                  className={`df-hud-btn px-2.5 py-1 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                                    currentQueen === 'fire' ? 'df-hud-btn-crimson' : 'text-stone-300'
                                  }`}
                                  title="Reine Fire : Titans Cracheurs (Météores) et boules de feu"
                                >
                                  <Flame className="w-3 h-3" />
                                  <span>Reine de Feu</span>
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`df-kbd px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                                  currentQueen === 'fire' ? 'text-orange-300' : 'text-amber-300'
                                }`}
                              >
                                {currentQueen === 'fire' ? (
                                  <>
                                    <Flame className="w-3 h-3 text-orange-400" />
                                    <span>Reine de Feu</span>
                                  </>
                                ) : (
                                  <>
                                    <Crown className="w-3 h-3 text-amber-300" />
                                    <span>Reine Standard</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Empty Slots placeholder */}
                    {Array.from({ length: 4 - currentRoom.players.length }).map((_, idx) => (
                      <div
                        key={`empty_${idx}`}
                        className="p-3 rounded-lg border border-dashed border-amber-900/40 bg-[#0d0907]/60 flex items-center justify-center text-stone-500 text-xs gap-2"
                      >
                        <User className="w-4 h-4 opacity-50" />
                        <span>Emplacement libre ({currentRoom.id})</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Room Chat */}
                <div className="df-hud-panel flex flex-col overflow-hidden h-[260px] sm:h-[300px]">
                  <div className="df-hud-header px-3 py-1.5 text-[11px] font-display font-bold tracking-wider uppercase text-amber-200 flex items-center gap-1.5">
                    <Send className="w-3 h-3 text-amber-300" />
                    <span>Tchat du salon</span>
                  </div>

                  {/* Message history */}
                  <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1.5 text-xs">
                    {currentRoom.chat.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-1.5 rounded text-[11px] ${
                          msg.system
                            ? 'bg-[#0b0806]/90 text-amber-300/80 italic text-center'
                            : 'bg-[#140e0a] border border-amber-900/35'
                        }`}
                      >
                        {!msg.system && <strong className="text-amber-300 mr-1.5">{msg.sender} :</strong>}
                        <span>{msg.text}</span>
                      </div>
                    ))}
                  </div>

                  {/* Chat input form */}
                  <form onSubmit={handleSendChat} className="p-1.5 bg-[#0c0806] border-t border-amber-900/40 flex gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message aux membres du terrier..."
                      maxLength={180}
                      className="flex-1 bg-[#16100c] border border-amber-900/50 rounded px-2 py-1 text-xs text-stone-200 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="df-hud-btn df-hud-btn-gold px-3 py-1 text-xs font-bold cursor-pointer"
                    >
                      Envoyer
                    </button>
                  </form>
                </div>
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-amber-900/45">
                <FantasyButton
                  variant="iron"
                  size="sm"
                  onClick={() => multiplayer.leaveRoom()}
                >
                  Quitter le Salon
                </FantasyButton>

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  {!isHost && (
                    <FantasyButton
                      variant={myPlayer?.isReady ? 'emerald' : 'iron'}
                      size="sm"
                      onClick={() => multiplayer.toggleReady()}
                    >
                      {myPlayer?.isReady ? 'Vous êtes Prêt' : 'Se déclarer Prêt'}
                    </FantasyButton>
                  )}

                  {isHost ? (
                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                      {!startValidation.canStart && startValidation.reason && (
                        <span
                          data-testid="mp-start-guard-reason"
                          className="text-[11px] font-mono text-amber-300/90"
                        >
                          {startValidation.reason}
                        </span>
                      )}
                      <FantasyButton
                        variant="gold"
                        size="md"
                        data-testid="mp-start-game-btn"
                        disabled={!startValidation.canStart}
                        onClick={() => multiplayer.startGame()}
                        icon={<Play className="w-4 h-4 fill-current" />}
                      >
                        Lancer ({currentRoom.players.length}/4 jou.)
                      </FantasyButton>
                    </div>
                  ) : (
                    <div className="text-xs text-stone-400 italic">
                      En attente que l'hôte lance la partie...
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ====================================================== */
            /* 2B. ROOM BROWSER & CREATION TABS                       */
            /* ====================================================== */
            <div className="flex flex-col gap-4 font-mono">
              {/* Tab Selector */}
              <div className="flex items-center gap-2 border-b border-amber-900/40 pb-2.5">
                <button
                  onClick={() => setActiveTab('browse')}
                  className={`df-hud-btn px-4 py-2 font-display text-xs font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer ${
                    activeTab === 'browse' ? 'df-hud-btn-gold' : 'text-stone-300'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Rejoindre ({availableRooms.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('create')}
                  className={`df-hud-btn px-4 py-2 font-display text-xs font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer ${
                    activeTab === 'create' ? 'df-hud-btn-gold' : 'text-stone-300'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Créer un Salon</span>
                </button>
              </div>

              {activeTab === 'browse' ? (
                /* Browse & Join by code */
                <div className="flex flex-col gap-4">
                  {/* Direct Code Join Form */}
                  <form
                    onSubmit={handleJoinByCode}
                    className="df-option p-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                      <Radio className="w-4 h-4 text-amber-300 shrink-0" />
                      <span className="font-display text-[11px] text-amber-200 font-bold tracking-wider uppercase whitespace-nowrap">
                        Code Salon :
                      </span>
                      <input
                        type="text"
                        data-testid="mp-join-code-input"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="Ex: K7M9X"
                        className="bg-[#090605] border border-amber-800/60 rounded px-2.5 py-1.5 text-xs text-amber-200 font-bold uppercase tracking-[0.14em] flex-1 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <FantasyButton
                      type="submit"
                      variant="gold"
                      size="sm"
                      disabled={!joinCodeInput.trim() || transportType === 'connecting'}
                    >
                      {transportType === 'connecting' ? 'Connexion...' : 'Rejoindre le Code'}
                    </FantasyButton>
                  </form>

                  {(transportType === 'connecting' || transportType === 'reconnecting') && (
                    <div className="df-option border-amber-500/60 p-2.5 text-xs text-amber-200 flex items-center justify-between gap-2">
                      <span>
                        {netStats.phase === 'ice_relay'
                          ? 'Connexion directe bloquée par la box/4G — bascule automatique sur relais TURN...'
                          : 'Recherche du salon et négociation P2P directe (STUN + TURN)...'}
                      </span>
                      <button
                        type="button"
                        onClick={() => multiplayer.leaveRoom()}
                        className="df-hud-btn px-2.5 py-1 text-[11px] text-stone-300 cursor-pointer shrink-0"
                      >
                        Annuler
                      </button>
                    </div>
                  )}

                  {/* Remote players connection notice */}
                  <div className="df-option p-3 text-xs text-stone-300 flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-display font-bold text-amber-100 block text-xs tracking-wide uppercase">
                        Connexion Multijoueur Mondiale (Peer-to-Peer)
                      </span>
                      <p className="text-[11px] text-stone-400 mt-0.5 leading-relaxed">
                        Jouez avec vos amis hors réseau local (4G/5G ou autre box). Collez leur <strong>lien d'invitation direct</strong> ou saisissez leur <strong>code de salon</strong> ci-dessus.
                      </p>
                    </div>
                  </div>

                  {/* Active Rooms List */}
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center text-xs text-stone-400">
                      <span className="font-display font-bold tracking-wider uppercase text-amber-200/85 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-amber-300" />
                        Salons publics ({availableRooms.length})
                      </span>
                      <button
                        onClick={() => multiplayer.getRooms()}
                        className="df-hud-btn px-2.5 py-1 text-[11px] text-amber-200 flex items-center gap-1.5 cursor-pointer font-bold"
                        title="Actualiser la liste des salons"
                      >
                        <RefreshCw className="w-3 h-3 text-amber-300" />
                        <span>Actualiser</span>
                      </button>
                    </div>

                    {availableRooms.length === 0 ? (
                      <div className="df-option p-8 text-center border-dashed flex flex-col items-center gap-3">
                        <Users className="w-8 h-8 text-amber-700/60" />
                        <div>
                          <p className="font-display text-amber-200/90 text-xs font-bold uppercase tracking-wider">
                            Aucun salon public en attente
                          </p>
                          <p className="text-stone-400 text-[11px] mt-1">
                            Créez votre propre salon et partagez le code avec vos amis pour commencer.
                          </p>
                        </div>
                        <FantasyButton
                          variant="gold"
                          size="sm"
                          onClick={() => setActiveTab('create')}
                        >
                          Créer le premier salon
                        </FantasyButton>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {availableRooms.map((r) => (
                          <div
                            key={r.id}
                            className="df-option p-3.5 flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex justify-between items-start gap-2">
                              <div>
                                <h4 className="font-display text-sm font-bold text-amber-100">{r.name}</h4>
                                <span className="text-[11px] text-stone-400 block mt-0.5">
                                  Hôte : <strong className="text-amber-300">{r.hostName}</strong> · Code :{' '}
                                  <span className="text-amber-200 font-bold">{r.id}</span>
                                </span>
                              </div>
                              <span
                                className={`df-kbd px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  r.mode === 'waves'
                                    ? 'text-amber-300'
                                    : r.mode === 'pvp'
                                    ? 'text-rose-300'
                                    : 'text-sky-300'
                                }`}
                              >
                                {r.mode === 'waves' ? 'Vagues' : r.mode === 'pvp' ? 'PvP' : 'CTF'}
                              </span>
                            </div>

                            <div className="flex justify-between items-center border-t border-amber-900/35 pt-2">
                              <span className="text-[11px] text-stone-400">
                                {r.playerCount}/{r.maxPlayers} joueurs
                              </span>
                              <FantasyButton
                                variant="gold"
                                size="sm"
                                onClick={() => multiplayer.joinRoom(r.id, pseudo)}
                              >
                                Rejoindre
                              </FantasyButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Create Room Form */
                <form onSubmit={handleCreateRoom} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="font-display text-xs text-amber-200 font-bold tracking-wider uppercase">
                      Nom du Salon :
                    </label>
                    <input
                      type="text"
                      value={createRoomName}
                      onChange={(e) => setCreateRoomName(e.target.value)}
                      placeholder={`Ex: La Guerre des Terriers de ${pseudo}`}
                      maxLength={32}
                      className="bg-[#090605] border border-amber-800/60 rounded-md px-3 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400 font-mono shadow-inner"
                    />
                  </div>

                  {/* Mode Configuration Cards */}
                  <div className="flex flex-col gap-2">
                    <label className="font-display text-xs text-amber-200 font-bold tracking-wider uppercase flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 text-amber-300" />
                      Choix du Mode de Jeu
                    </label>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {/* Mode 1: Waves */}
                      <button
                        type="button"
                        onClick={() => setCreateMode('waves')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'waves' ? 'df-option-gold' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-amber-300 font-display font-bold text-sm mb-1">
                            <Waves className="w-4 h-4" />
                            <span>Vagues d'Attaques</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            Coopérez pour miner, vous étendre sur le mucus et repousser les invasions souterraines (Boss toutes les 5 vagues).
                          </p>
                        </div>

                        {createMode === 'waves' && (
                          <div className="mt-3 pt-2 border-t border-amber-800/50 flex items-center justify-between text-[10px]">
                            <span className="text-stone-400">Objectif :</span>
                            <div className="flex gap-1">
                              {[10, 20, 999].map((w) => (
                                <span
                                  key={w}
                                  onClick={(e) => { e.stopPropagation(); setCreateWaveLimit(w); }}
                                  className={`df-hud-btn px-1.5 py-0.5 cursor-pointer font-bold ${
                                    createWaveLimit === w ? 'df-hud-btn-gold' : 'text-stone-400'
                                  }`}
                                >
                                  {w === 999 ? 'Infini' : `${w} v.`}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </button>

                      {/* Mode 2: PvP */}
                      <button
                        type="button"
                        onClick={() => setCreateMode('pvp')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'pvp' ? 'df-option-crimson' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-rose-300 font-display font-bold text-sm mb-1">
                            <Swords className="w-4 h-4" />
                            <span>Match à Mort</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            Chaque joueur défend son terrier et sa Reine. Récoltez en zone neutre, levez votre armée et abattez les Reines adverses !
                          </p>
                        </div>

                        <div className="mt-3 pt-2 border-t border-amber-900/40 text-[10px] text-rose-300 font-display uppercase tracking-wider font-bold">
                          PvP Total
                        </div>
                      </button>

                      {/* Mode 3: CTF */}
                      <button
                        type="button"
                        onClick={() => setCreateMode('ctf')}
                        className={`df-option p-3.5 text-left flex flex-col justify-between cursor-pointer ${
                          createMode === 'ctf' ? 'border-sky-400 bg-sky-950/45' : ''
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-sky-300 font-display font-bold text-sm mb-1">
                            <Flag className="w-4 h-4" />
                            <span>Capture Drapeau</span>
                          </div>
                          <p className="text-[11px] text-stone-400 leading-relaxed">
                            La Relique Sacrée de Nectar est au centre. Récupérez-la avec vos combattants et ramenez-la dans votre base !
                          </p>
                        </div>

                        {createMode === 'ctf' && (
                          <div className="mt-3 pt-2 border-t border-sky-800/50 flex items-center justify-between text-[10px]">
                            <span className="text-stone-400">Objectif :</span>
                            <div className="flex gap-1">
                              {[3, 5, 7].map((s) => (
                                <span
                                  key={s}
                                  onClick={(e) => { e.stopPropagation(); setCreateFlagScore(s); }}
                                  className={`df-hud-btn px-1.5 py-0.5 cursor-pointer font-bold ${
                                    createFlagScore === s ? 'df-hud-btn-sky' : 'text-stone-400'
                                  }`}
                                >
                                  {s} rel.
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </button>
                    </div>
                  </div>

                  <FantasyButton
                    type="submit"
                    variant="gold"
                    size="lg"
                    icon={<Crown className="w-4 h-4" />}
                    className="w-full mt-2"
                  >
                    Créer et ouvrir le salon
                  </FantasyButton>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
