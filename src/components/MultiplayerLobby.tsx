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
  LobbyPlayer,
  ChatMessage,
  NetworkStats,
} from '../game/multiplayer';
import { QueenType } from '../game/types';

interface MultiplayerLobbyProps {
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
  onStartGame,
  onClose,
  onSoloStart,
}) => {
  const [pseudo, setPseudo] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('ant_colony_pseudo') || `Fourmi-${Math.floor(100 + Math.random() * 900)}`;
    }
    return 'Fourmi-Alpha';
  });

  const [activeTab, setActiveTab] = useState<'browse' | 'create'>('browse');
  const [currentRoom, setCurrentRoom] = useState<RoomData | null>(multiplayer.currentRoom);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>(multiplayer.availableRooms);
  const [isConnected, setIsConnected] = useState<boolean>(multiplayer.isConnected || multiplayer.p2pConnected);
  const [transportType, setTransportType] = useState<string>(multiplayer.transportType);
  const [netStats, setNetStats] = useState<NetworkStats>(() => multiplayer.getNetworkStats());
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Create Room Form State
  const [createRoomName, setCreateRoomName] = useState<string>('');
  const [createMode, setCreateMode] = useState<GameMode>('waves');
  const [createWaveLimit, setCreateWaveLimit] = useState<number>(10);
  const [createFlagScore, setCreateFlagScore] = useState<number>(3);

  // Chat input
  const [chatInput, setChatInput] = useState<string>('');
  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync pseudo to localStorage
  const handlePseudoChange = (val: string) => {
    const cleaned = val.substring(0, 16);
    setPseudo(cleaned);
    if (typeof window !== 'undefined') {
      localStorage.setItem('ant_colony_pseudo', cleaned);
    }
  };

  // Check URL query parameters for auto-join (?room=CODE or ?join=CODE)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room') || params.get('join');
    if (roomParam && !currentRoom) {
      const code = roomParam.trim().toUpperCase();
      setJoinCodeInput(code);
      console.log(`[Multiplayer] Auto-joining room from URL parameter: ${code}`);
      multiplayer.joinRoom(code, pseudo);
    }
  }, [pseudo, currentRoom]);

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
    const rName = createRoomName.trim() || `Colonie de ${pseudo}`;
    multiplayer.createRoom(pseudo, rName, createMode, createWaveLimit, createFlagScore);
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCodeInput.trim()) return;
    let input = joinCodeInput.trim();
    if (input.includes('room=')) {
      const match = input.match(/[?&]room=([^&]+)/);
      if (match) input = decodeURIComponent(match[1]);
    } else if (input.includes('join=')) {
      const match = input.match(/[?&]join=([^&]+)/);
      if (match) input = decodeURIComponent(match[1]);
    }
    input = input.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase();
    multiplayer.joinRoom(input, pseudo);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 font-sans text-neutral-100 animate-fadeIn">
      <div className="relative w-full max-w-4xl bg-neutral-950 border-2 border-amber-900/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* ======================================================== */}
        {/* 1. LOBBY TOP BAR                                         */}
        {/* ======================================================== */}
        <div className="flex justify-between items-center px-4 py-3 bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border-b border-amber-900/80">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-600/60 flex items-center justify-center">
              <Users className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold font-mono tracking-wider text-amber-300">
                SALON MULTIJOUEUR PEER-TO-PEER
              </h2>
              <p className="text-[10px] sm:text-[11px] text-neutral-400 font-mono">
                Connectez-vous avec vos amis, choisissez votre colonie et lancez la guerre des terriers
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Worldwide P2P Connection Status & Ping Indicator */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono border ${
                transportType === 'reconnecting'
                  ? 'bg-amber-950/80 border-amber-500 text-amber-300'
                  : isConnected
                  ? transportType === 'webrtc'
                    ? 'bg-emerald-950/80 border-emerald-500 text-emerald-300'
                    : 'bg-sky-950/80 border-sky-600/80 text-sky-300'
                  : 'bg-red-950/80 border-red-600/80 text-red-300'
              }`}
              title={
                transportType === 'webrtc'
                  ? `Connecté directement en P2P WebRTC (${netStats.usingTurn ? 'Relais TURN anti-NAT' : 'STUN Direct'})`
                  : transportType === 'reconnecting'
                  ? `Tentative de reconnexion P2P #${netStats.reconnectAttempt}...`
                  : 'Réseau prêt (P2P WebRTC STUN + TURN)'
              }
            >
              <Globe className="w-3 h-3 shrink-0" />
              <span>
                {transportType === 'reconnecting'
                  ? `Reconnexion (#${netStats.reconnectAttempt})...`
                  : !isConnected
                  ? 'Hors Ligne'
                  : transportType === 'webrtc'
                  ? `P2P Direct${netStats.usingTurn ? ' (TURN)' : ''}${netStats.latencyMs !== null && netStats.latencyMs > 0 ? ` · ${netStats.latencyMs}ms` : ''}`
                  : 'Réseau P2P Prêt'}
              </span>
            </div>

            {(!isConnected || transportType === 'reconnecting') && (
              <button
                type="button"
                onClick={() => multiplayer.reconnectNow()}
                className="px-2 py-1 bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/70 rounded text-[10px] font-mono font-bold text-amber-300 flex items-center gap-1 cursor-pointer transition-colors"
                title="Forcer une reconnexion P2P immédiate"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnecter</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
              title="Fermer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Pseudo Configuration Banner */}
        <div className="px-4 py-2 bg-neutral-900/60 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-amber-400" />
            <span className="text-neutral-400 font-bold">VOTRE PSEUDO :</span>
            <input
              type="text"
              value={pseudo}
              onChange={(e) => handlePseudoChange(e.target.value)}
              placeholder="Pseudo de joueur"
              maxLength={16}
              className="bg-neutral-950 border border-amber-700/60 rounded px-2.5 py-1 text-amber-300 font-bold text-xs focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-neutral-500 text-[11px]">Pas d'amis en ligne ?</span>
            <button
              onClick={onSoloStart}
              className="px-3 py-1 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-amber-500 text-amber-300 rounded text-xs font-bold transition-colors cursor-pointer"
            >
              Partie Solo
            </button>
          </div>
        </div>

        {/* Error notification */}
        {errorMessage && (
          <div className="bg-red-950 border-b border-red-600 px-4 py-1.5 text-xs font-mono text-red-200 text-center animate-pulse">
            ⚠️ {errorMessage}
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
              <div className="bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border border-amber-800/80 rounded-xl p-3 sm:p-4 shadow-xl flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-amber-300">{currentRoom.name}</h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-neutral-800 border border-neutral-700 text-neutral-300">
                      {currentRoom.players.length}/4 Joueurs
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                    <span className="text-neutral-400">Code salon :</span>
                    <button
                      onClick={copyRoomCode}
                      className="px-2 py-0.5 bg-neutral-900 hover:bg-neutral-800 border border-amber-600/70 rounded text-amber-300 font-bold flex items-center gap-1 cursor-pointer"
                      title="Copier le code pour inviter un ami"
                    >
                      <span>{currentRoom.id}</span>
                      {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    </button>
                    {copiedCode && <span className="text-emerald-400 text-[10px]">Code copié !</span>}

                    {/* Direct Invite Link Button for Remote Players outside Local Network */}
                    <button
                      onClick={copyShareLink}
                      className="px-2.5 py-0.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/80 rounded text-amber-300 font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      title="Copier le lien direct d'invitation pour les amis distants (4G/5G, autre réseau Wi-Fi)"
                    >
                      <Link className="w-3 h-3 text-amber-400" />
                      <span>{copiedLink ? '✓ Lien copié !' : 'Copier le lien d’invitation direct'}</span>
                    </button>
                    {copiedLink && (
                      <span className="text-emerald-400 text-[10px]">
                        Lien prêt à envoyer (compatible tout réseau) !
                      </span>
                    )}
                  </div>
                </div>

                {/* Mode Selector for Host / Display for joined */}
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] text-neutral-400 uppercase tracking-wider">
                    Mode configuré {isHost && '(Vous êtes hôte)'} :
                  </span>

                  {isHost ? (
                    <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-lg border border-neutral-700">
                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'waves' })}
                        className={`px-2 py-1 rounded text-xs flex items-center gap-1 font-bold cursor-pointer transition-colors ${
                          currentRoom.config.mode === 'waves'
                            ? 'bg-amber-600 text-neutral-950'
                            : 'text-neutral-400 hover:text-amber-300'
                        }`}
                      >
                        <Waves className="w-3.5 h-3.5" />
                        <span>Vagues d'Attaques</span>
                      </button>

                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'pvp' })}
                        className={`px-2 py-1 rounded text-xs flex items-center gap-1 font-bold cursor-pointer transition-colors ${
                          currentRoom.config.mode === 'pvp'
                            ? 'bg-rose-600 text-white'
                            : 'text-neutral-400 hover:text-rose-300'
                        }`}
                      >
                        <Swords className="w-3.5 h-3.5" />
                        <span>Match à Mort (PvP)</span>
                      </button>

                      <button
                        onClick={() => multiplayer.updateConfig({ mode: 'ctf' })}
                        className={`px-2 py-1 rounded text-xs flex items-center gap-1 font-bold cursor-pointer transition-colors ${
                          currentRoom.config.mode === 'ctf'
                            ? 'bg-sky-600 text-white'
                            : 'text-neutral-400 hover:text-sky-300'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                        <span>Capture Drapeau</span>
                      </button>
                    </div>
                  ) : (
                    <div className="px-3 py-1 bg-neutral-900 border border-amber-600/60 rounded-lg text-amber-300 font-bold text-xs flex items-center gap-1.5">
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
                    <div className="flex items-center gap-1 text-[11px] text-neutral-400 mt-1">
                      <span>Vagues :</span>
                      {[10, 20, 999].map((w) => (
                        <button
                          key={w}
                          onClick={() => multiplayer.updateConfig({ waveLimit: w })}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.waveLimit === w
                              ? 'bg-amber-600 text-neutral-950'
                              : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300'
                          }`}
                        >
                          {w === 999 ? 'Infini' : `${w} vagues`}
                        </button>
                      ))}
                    </div>
                  )}

                  {isHost && currentRoom.config.mode === 'ctf' && (
                    <div className="flex items-center gap-1 text-[11px] text-neutral-400 mt-1">
                      <span>Points pour gagner :</span>
                      {[3, 5, 7].map((score) => (
                        <button
                          key={score}
                          onClick={() => multiplayer.updateConfig({ flagScoreLimit: score })}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                            currentRoom.config.flagScoreLimit === score
                              ? 'bg-sky-600 text-white'
                              : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300'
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
              <div className="bg-neutral-900/60 border border-neutral-800 rounded-lg p-2.5 text-xs text-neutral-300 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-amber-300 block">
                    {currentRoom.config.mode === 'waves'
                      ? '🌊 MODE VAGUES COOPÉRATIVES :'
                      : currentRoom.config.mode === 'pvp'
                      ? '⚔️ MODE MATCH À MORT (LES UNS CONTRE LES AUTRES) :'
                      : '🚩 MODE CAPTURE DE DRAPEAU (CTF) :'}
                  </span>
                  <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                    {currentRoom.config.mode === 'waves'
                      ? 'Rejoignez vos forces dans le terrier pour miner, récolter et défendre la Reine contre les vagues souterraines et les boss toutes les 5 vagues.'
                      : currentRoom.config.mode === 'pvp'
                      ? 'Chaque joueur commence dans son propre terrier avec sa Reine. Récoltez en zone neutre, posez vos casernes de combat et détruisez les Reines adverses !'
                      : 'La Relique de Nectar Royal apparaît au centre. Seules vos unités de combat (Soldats, Cracheuses, Titans) peuvent la porter et doivent la ramener à votre Reine pour marquer !'}
                  </p>
                </div>
              </div>

              {/* Worldwide P2P Direct Connect Helper Card */}
              <div className="bg-emerald-950/40 border border-emerald-600/50 rounded-xl p-2.5 sm:p-3 text-xs flex flex-wrap items-center justify-between gap-2.5 shadow">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <span className="font-bold text-emerald-300 block text-[11px] sm:text-xs">
                      Partie ouverte à distance (4G/5G, box différentes, hors réseau local) :
                    </span>
                    <p className="text-[10px] sm:text-[11px] text-emerald-200/80 mt-0.5">
                      Partagez le <strong>lien d'invitation direct</strong> ou le code <strong>{currentRoom.id}</strong>. Connexion P2P WebRTC renforcée (STUN + relais TURN anti-NAT + reconnexion auto).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={copyShareLink}
                  className="px-3 py-1 bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/80 rounded-lg text-emerald-200 font-bold text-xs shrink-0 cursor-pointer flex items-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{copiedLink ? '✓ Lien copié !' : 'Partager l’invitation'}</span>
                </button>
              </div>

              {/* Player Slots Grid & Room Chat in Two Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left: Player Slots */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    Fourmis dans la partie ({currentRoom.players.length}/4) :
                  </span>

                  <div className="flex flex-col gap-2">
                    {currentRoom.players.map((p) => {
                      const isMe = p.id === multiplayer.myPlayerId;
                      const currentQueen: QueenType = p.queenType || 'standard';
                      return (
                        <div
                          key={p.id}
                          data-testid={`player-card-${p.id}`}
                          className={`p-3 rounded-xl border flex flex-col gap-2.5 shadow ${
                            TEAM_BG[p.team] || 'bg-neutral-900 border-neutral-700'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-lg bg-neutral-950/80 border border-neutral-700 flex items-center justify-center font-bold text-base shrink-0">
                                {currentQueen === 'fire' ? '🔥' : '🐜'}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-sm text-neutral-100 truncate">{p.pseudo}</span>
                                  {p.isHost && (
                                    <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-400 border border-amber-600/60 rounded text-[9px] font-bold flex items-center gap-0.5">
                                      <Crown className="w-2.5 h-2.5" /> HÔTE
                                    </span>
                                  )}
                                  {isMe && (
                                    <span className="px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 border border-emerald-600/60 rounded text-[9px] font-bold">
                                      VOUS
                                    </span>
                                  )}
                                  {typeof p.pingMs === 'number' && p.pingMs > 0 && (
                                    <span className="px-1.5 py-0.2 bg-neutral-900/90 text-emerald-300 border border-neutral-700 rounded text-[9px] font-mono tabular-nums">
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
                                  className="bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-[11px] text-amber-300 font-bold focus:outline-none"
                                >
                                  <option value="red">Rouge</option>
                                  <option value="blue">Bleu</option>
                                  <option value="green">Vert</option>
                                  <option value="purple">Violet</option>
                                </select>
                              )}

                              {/* Ready badge */}
                              <span
                                className={`px-2 py-1 rounded text-xs font-bold border ${
                                  p.isReady
                                    ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                                    : 'bg-neutral-900 text-neutral-400 border-neutral-700'
                                }`}
                              >
                                {p.isReady ? '✓ Prêt' : 'En attente'}
                              </span>
                            </div>
                          </div>

                          {/* Queen Selection directly on Player Card */}
                          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] uppercase tracking-wider text-neutral-300/80 font-bold flex items-center gap-1">
                              <Crown className="w-3 h-3 text-amber-400" />
                              Reine :
                            </span>

                            {isMe ? (
                              <div className="flex items-center gap-1.5 flex-1 justify-end" role="group" aria-label="Choix de la Reine">
                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'standard'}
                                  onClick={() => multiplayer.setQueenType('standard')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                                    currentQueen === 'standard'
                                      ? 'bg-amber-600 text-neutral-950 border-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.35)]'
                                      : 'bg-neutral-950/80 text-neutral-300 border-neutral-700 hover:border-amber-500/70 hover:text-amber-300'
                                  }`}
                                  title="Reine Standard : Titans CaC blindés et acide classique"
                                >
                                  <Crown className="w-3 h-3" />
                                  <span>Reine Standard</span>
                                </button>

                                <button
                                  type="button"
                                  aria-pressed={currentQueen === 'fire'}
                                  onClick={() => multiplayer.setQueenType('fire')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition-all cursor-pointer ${
                                    currentQueen === 'fire'
                                      ? 'bg-orange-600 text-white border-orange-400 shadow-[0_0_10px_rgba(249,115,22,0.45)]'
                                      : 'bg-neutral-950/80 text-neutral-300 border-neutral-700 hover:border-orange-500/70 hover:text-orange-300'
                                  }`}
                                  title="Reine Fire : Titans Cracheurs (Météores) et boules de feu"
                                >
                                  <Flame className="w-3 h-3" />
                                  <span>Reine Fire</span>
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold border flex items-center gap-1 ${
                                  currentQueen === 'fire'
                                    ? 'bg-orange-950/90 text-orange-300 border-orange-600/70'
                                    : 'bg-amber-950/90 text-amber-300 border-amber-600/70'
                                }`}
                              >
                                {currentQueen === 'fire' ? (
                                  <>
                                    <Flame className="w-3 h-3 text-orange-400" />
                                    <span>Reine Fire</span>
                                  </>
                                ) : (
                                  <>
                                    <Crown className="w-3 h-3 text-amber-400" />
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
                        className="p-3 rounded-xl border border-dashed border-neutral-800 bg-neutral-950/40 flex items-center justify-center text-neutral-600 text-xs gap-2"
                      >
                        <User className="w-4 h-4 opacity-40" />
                        <span>Emplacement libre pour un joueur ({currentRoom.id})</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Room Chat */}
                <div className="flex flex-col bg-neutral-900/70 border border-neutral-800 rounded-xl overflow-hidden h-[260px] sm:h-[300px]">
                  <div className="px-3 py-1.5 bg-neutral-900 border-b border-neutral-800 text-[11px] font-bold text-neutral-400 flex items-center gap-1.5">
                    <Send className="w-3 h-3 text-amber-400" />
                    <span>Tchat du salon</span>
                  </div>

                  {/* Message history */}
                  <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-1.5 text-xs">
                    {currentRoom.chat.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-1.5 rounded text-[11px] ${
                          msg.system
                            ? 'bg-neutral-950/80 text-amber-300/80 italic text-center'
                            : 'bg-neutral-950/60 border border-neutral-800/80'
                        }`}
                      >
                        {!msg.system && <strong className="text-amber-400 mr-1.5">{msg.sender} :</strong>}
                        <span>{msg.text}</span>
                      </div>
                    ))}
                  </div>

                  {/* Chat input form */}
                  <form onSubmit={handleSendChat} className="p-1.5 bg-neutral-950 border-t border-neutral-800 flex gap-1">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Message aux membres du terrier..."
                      maxLength={180}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="px-3 py-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-neutral-950 rounded text-xs font-bold transition-colors cursor-pointer"
                    >
                      Envoyer
                    </button>
                  </form>
                </div>
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-neutral-800">
                <button
                  onClick={() => multiplayer.leaveRoom()}
                  className="px-4 py-2 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 hover:text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                >
                  Quitter le Salon
                </button>

                <div className="flex items-center gap-2">
                  {/* Ready Toggle Button */}
                  <button
                    onClick={() => multiplayer.toggleReady()}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                      myPlayer?.isReady
                        ? 'bg-emerald-950 text-emerald-300 border-emerald-600'
                        : 'bg-neutral-900 hover:bg-neutral-800 text-amber-300 border-amber-600/70'
                    }`}
                  >
                    {myPlayer?.isReady ? '✓ Vous êtes Prêt' : 'Se déclarer Prêt'}
                  </button>

                  {/* Start Game Button (Host Only) */}
                  {isHost ? (
                    <button
                      onClick={() => multiplayer.startGame()}
                      className="px-6 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold rounded-lg text-sm shadow-xl flex items-center gap-2 transition-transform hover:scale-102 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>LANCER LA PARTIE ({currentRoom.players.length} JOU.)</span>
                    </button>
                  ) : (
                    <div className="text-xs text-neutral-400 italic">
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
              <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
                <button
                  onClick={() => setActiveTab('browse')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'browse'
                      ? 'bg-amber-600 text-neutral-950'
                      : 'text-neutral-400 hover:text-amber-300 bg-neutral-900/60'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Rejoindre une Partie ({availableRooms.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('create')}
                  className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    activeTab === 'create'
                      ? 'bg-amber-600 text-neutral-950'
                      : 'text-neutral-400 hover:text-amber-300 bg-neutral-900/60'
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
                    className="p-3 bg-neutral-900/80 border border-neutral-800 rounded-xl flex flex-wrap items-center justify-between gap-2 shadow"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                      <Radio className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-xs text-neutral-300 font-bold whitespace-nowrap">CODE SALON DIRECT :</span>
                      <input
                        type="text"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="Ex: FOURMI-42"
                        className="bg-neutral-950 border border-neutral-700 rounded px-2.5 py-1 text-xs text-amber-300 font-bold uppercase tracking-wider flex-1 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!joinCodeInput.trim()}
                      className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-neutral-950 rounded text-xs font-bold transition-colors cursor-pointer"
                    >
                      Rejoindre le Code
                    </button>
                  </form>

                  {/* Remote players connection notice */}
                  <div className="bg-neutral-900/60 border border-neutral-800 rounded-xl p-2.5 sm:p-3 text-xs text-neutral-300 flex items-start gap-2.5">
                    <Globe className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-neutral-200 block text-xs">
                        Connexion Multijoueur Mondiale (Peer-to-Peer STUN) :
                      </span>
                      <p className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                        Vous pouvez jouer avec vos amis même s'ils sont hors de votre réseau local (en 4G/5G, sur une autre box ou à distance). Collez leur <strong>lien d'invitation direct</strong> ou tapez leur <strong>code de salon</strong> ci-dessus !
                      </p>
                    </div>
                  </div>

                  {/* Active Rooms List */}
                  <div className="flex flex-col gap-2">
                    <div className="flex justify-between items-center text-xs text-neutral-400">
                      <span className="font-bold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-amber-400" />
                        SALONS PUBLICS EN COURS ({availableRooms.length}) :
                      </span>
                      <button
                        onClick={() => multiplayer.getRooms()}
                        className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer font-bold transition-colors bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 hover:border-amber-500/80 px-2 py-0.5 rounded shadow"
                        title="Actualiser la liste des salons"
                      >
                        <RefreshCw className="w-3 h-3 text-amber-400" />
                        <span>Actualiser</span>
                      </button>
                    </div>

                    {availableRooms.length === 0 ? (
                      <div className="p-8 text-center bg-neutral-900/40 border border-dashed border-neutral-800 rounded-xl flex flex-col items-center gap-3">
                        <Users className="w-8 h-8 text-neutral-600" />
                        <div>
                          <p className="text-neutral-400 text-xs font-bold">Aucun salon public en attente pour le moment</p>
                          <p className="text-neutral-500 text-[11px] mt-0.5">
                            Créez votre propre salon et partagez le code avec vos amis pour commencer !
                          </p>
                        </div>
                        <button
                          onClick={() => setActiveTab('create')}
                          className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-neutral-950 font-bold text-xs rounded transition-colors cursor-pointer"
                        >
                          Créer le premier salon
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {availableRooms.map((r) => (
                          <div
                            key={r.id}
                            className="p-3 bg-neutral-900/90 hover:bg-neutral-900 border border-neutral-800 hover:border-amber-700/80 rounded-xl transition-all shadow flex flex-col justify-between gap-2.5"
                          >
                            <div className="flex justify-between items-start">
                              <div>
                                <h4 className="text-sm font-bold text-neutral-100">{r.name}</h4>
                                <span className="text-[11px] text-neutral-400 block mt-0.5">
                                  Hôte : <strong className="text-amber-400">{r.hostName}</strong> · Code :{' '}
                                  <span className="text-amber-300 font-bold">{r.id}</span>
                                </span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  r.mode === 'waves'
                                    ? 'bg-amber-950/80 border-amber-600 text-amber-300'
                                    : r.mode === 'pvp'
                                    ? 'bg-rose-950/80 border-rose-600 text-rose-300'
                                    : 'bg-sky-950/80 border-sky-600 text-sky-300'
                                }`}
                              >
                                {r.mode === 'waves' ? '🌊 Vagues' : r.mode === 'pvp' ? '⚔️ PvP' : '🚩 CTF'}
                              </span>
                            </div>

                            <div className="flex justify-between items-center border-t border-neutral-800/80 pt-2">
                              <span className="text-[11px] text-neutral-400">
                                {r.playerCount}/{r.maxPlayers} joueurs
                              </span>
                              <button
                                onClick={() => multiplayer.joinRoom(r.id, pseudo)}
                                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-neutral-950 rounded text-xs font-bold transition-colors cursor-pointer"
                              >
                                Rejoindre
                              </button>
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
                    <label className="text-xs text-neutral-300 font-bold">NOM DU SALON :</label>
                    <input
                      type="text"
                      value={createRoomName}
                      onChange={(e) => setCreateRoomName(e.target.value)}
                      placeholder={`Ex: La Guerre des Terriers de ${pseudo}`}
                      maxLength={32}
                      className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-amber-400 font-mono"
                    />
                  </div>

                  {/* Mode Configuration Cards */}
                  <div className="flex flex-col gap-2">
                    <label className="text-xs text-neutral-300 font-bold flex items-center gap-1.5">
                      <Settings className="w-3.5 h-3.5 text-amber-400" />
                      CHOIX DU MODE DE JEU :
                    </label>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {/* Mode 1: Waves */}
                      <button
                        type="button"
                        onClick={() => setCreateMode('waves')}
                        className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                          createMode === 'waves'
                            ? 'bg-amber-950/70 border-amber-500 shadow-lg'
                            : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-amber-400 font-bold text-sm mb-1">
                            <Waves className="w-4 h-4" />
                            <span>1. Vagues d'Attaques</span>
                          </div>
                          <p className="text-[11px] text-neutral-400 leading-relaxed">
                            Coopérez pour miner, vous étendre sur le mucus et repousser les invasions prédatrices souterraines (Boss à la vague 5).
                          </p>
                        </div>

                        {createMode === 'waves' && (
                          <div className="mt-3 pt-2 border-t border-amber-900/60 flex items-center justify-between text-[10px]">
                            <span className="text-neutral-400">Objectif :</span>
                            <div className="flex gap-1">
                              {[10, 20, 999].map((w) => (
                                <span
                                  key={w}
                                  onClick={(e) => { e.stopPropagation(); setCreateWaveLimit(w); }}
                                  className={`px-1.5 py-0.5 rounded cursor-pointer font-bold ${
                                    createWaveLimit === w ? 'bg-amber-600 text-neutral-950' : 'bg-neutral-800 text-neutral-400'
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
                        className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                          createMode === 'pvp'
                            ? 'bg-rose-950/70 border-rose-500 shadow-lg'
                            : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-rose-400 font-bold text-sm mb-1">
                            <Swords className="w-4 h-4" />
                            <span>2. Les Uns Contre Les Autres</span>
                          </div>
                          <p className="text-[11px] text-neutral-400 leading-relaxed">
                            Chaque joueur défend son terrier et sa Reine. Récoltez en zone neutre, levez votre armée et abattez les Reines adverses !
                          </p>
                        </div>

                        <div className="mt-3 pt-2 border-t border-neutral-800 text-[10px] text-rose-300 font-bold">
                          ⚔️ Match à Mort (PvP total)
                        </div>
                      </button>

                      {/* Mode 3: CTF */}
                      <button
                        type="button"
                        onClick={() => setCreateMode('ctf')}
                        className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                          createMode === 'ctf'
                            ? 'bg-sky-950/70 border-sky-500 shadow-lg'
                            : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-1.5 text-sky-400 font-bold text-sm mb-1">
                            <Flag className="w-4 h-4" />
                            <span>3. Capture de Drapeau</span>
                          </div>
                          <p className="text-[11px] text-neutral-400 leading-relaxed">
                            La Relique Sacrée de Nectar est au centre. Récupérez-la avec vos ouvrières ou soldats et ramenez-la dans votre base !
                          </p>
                        </div>

                        {createMode === 'ctf' && (
                          <div className="mt-3 pt-2 border-t border-sky-900/60 flex items-center justify-between text-[10px]">
                            <span className="text-neutral-400">Score pour gagner :</span>
                            <div className="flex gap-1">
                              {[3, 5, 7].map((s) => (
                                <span
                                  key={s}
                                  onClick={(e) => { e.stopPropagation(); setCreateFlagScore(s); }}
                                  className={`px-1.5 py-0.5 rounded cursor-pointer font-bold ${
                                    createFlagScore === s ? 'bg-sky-600 text-white' : 'bg-neutral-800 text-neutral-400'
                                  }`}
                                >
                                  {s} reliques
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold rounded-xl text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer transition-transform hover:scale-101 mt-2"
                  >
                    <Crown className="w-4 h-4" />
                    <span>CRÉER ET OUVRIR LE SALON</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
