/**
 * Ant Colony - StarCraft II Arcade Sim
 * Hardened Zero-Server WebRTC Peer-to-Peer Engine (Multi-STUN + Multi-TURN + Auto-Relay Failover)
 *
 * Features:
 * - Unambiguous 5-char short room codes (33M+ combinations) + automatic host ID-collision recovery
 * - Smart environment detection: pure P2P mode on Windows (.exe) & Android (.apk) with zero dead localhost WS spam
 * - 2-Stage NAT Punching: fast STUN/TURN ('all') -> automatic forced TURN relay ('relay') failover on strict 4G/box NAT
 * - Proactive RTCPeerConnection ICE restart on transient drops + 8s connect watchdog timeout
 * - Mid-match 45s disconnect grace period with idempotent reconnectToken slot recovery & host state resync
 * - Enforced multiplayer start rules (min 2 players, all ready, >= 2 teams for PvP/CTF)
 * - Heartbeat PING/PONG RTT monitoring, message deduplication & offline reliable message buffering
 */

import Peer, { DataConnection } from 'peerjs';
import { QueenType } from './types';
import { hashRoomPassword } from '../firebase/socialUtils';

export type GameMode = 'waves' | 'pvp' | 'ctf';
export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';
export type TransportType =
  | 'webrtc'
  | 'websocket'
  | 'p2p_ready'
  | 'reconnecting'
  | 'connecting'
  | 'disconnected';

export type ConnectionPhase =
  | 'idle'
  | 'p2p_ready'
  | 'signaling'
  | 'ice_direct'
  | 'ice_relay'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface RoomConfig {
  mode: GameMode;
  waveLimit: number;
  flagScoreLimit: number;
  mapSeed: number;
  initialFood: number;
}

export interface LobbyPlayer {
  id: string;
  pseudo: string;
  team: 'red' | 'blue' | 'green' | 'purple';
  color: string;
  isHost: boolean;
  isReady: boolean;
  isConnected?: boolean;
  queenType?: QueenType;
  pingMs?: number;
  reconnectToken?: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  time: number;
  system?: boolean;
}

export interface RoomData {
  id: string;
  name: string;
  hostId: string;
  config: RoomConfig;
  status: 'lobby' | 'playing' | 'ended';
  players: LobbyPlayer[];
  chat: ChatMessage[];
  createdAt: number;
  hasPassword?: boolean;
  passwordHash?: string;
  ctfState?: {
    flagCarrierId: string | null;
    flagCarrierTeam: string | null;
    flagPos: { x: number; y: number };
    scores: Record<string, number>;
  };
}

export interface RoomSummary {
  id: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  mode: GameMode;
  status: 'lobby' | 'playing' | 'ended';
  hasPassword?: boolean;
  passwordHash?: string;
  hostUid?: string;
  source?: 'firebase' | 'ws';
}

export interface NetworkStats {
  transport: TransportType;
  phase: ConnectionPhase;
  latencyMs: number | null;
  quality: ConnectionQuality;
  peerCount: number;
  reconnectAttempt: number;
  usingTurn: boolean;
  relayForced: boolean;
  canBrowsePublicRooms: boolean;
}

export interface MultiplayerStartValidation {
  canStart: boolean;
  reason?: string;
}

type EventListener = (data: any) => void;

// Worldwide redundant ICE pool: multi-provider STUN + UDP/TCP/TLS TURN relays for strict NAT/4G/5G/boxes
export const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.services.mozilla.com' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.nextcloud.com:443' },
  { urls: 'stun:stun.relay.metered.ca:80' },
  {
    urls: [
      'turn:openrelay.metered.ca:80',
      'turn:openrelay.metered.ca:443',
      'turn:openrelay.metered.ca:443?transport=tcp',
      'turns:openrelay.metered.ca:443?transport=tcp',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: [
      'turn:global.relay.metered.ca:80',
      'turn:global.relay.metered.ca:443',
      'turn:global.relay.metered.ca:443?transport=tcp',
    ],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

const TEAM_COLORS: Record<string, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#10b981',
  purple: '#a855f7',
};

// Unambiguous uppercase alphanumeric set (excludes 0/O/1/I/L for clear voice callouts)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;

const MAX_RECONNECT_ATTEMPTS = 6;
const HEARTBEAT_INTERVAL_MS = 2500;
const HEARTBEAT_TIMEOUT_MS = 9500;
const JOIN_CONNECT_TIMEOUT_MS = 7500;
const IN_GAME_DISCONNECT_GRACE_MS = 45000;
const PEER_KEEPALIVE_MS = 5000;

export function generateShortRoomCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/**
 * Normalizes a pasted invite URL, short 5-char code, or legacy WORD-NN code.
 */
export function normalizeRoomCode(raw: string): string {
  let input = String(raw || '').trim();
  if (!input) return '';

  const urlMatch = input.match(/[?&](?:room|join)=([^&#\s]+)/i);
  if (urlMatch) {
    try {
      input = decodeURIComponent(urlMatch[1]);
    } catch {
      input = urlMatch[1];
    }
  }
  return input.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 20);
}

export function formatP2PPeerId(roomCode: string): string {
  const sanitized = normalizeRoomCode(roomCode).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `ant-colony-p2p-${sanitized}`;
}

export function classifyConnectionQuality(latencyMs: number | null, connected: boolean): ConnectionQuality {
  if (!connected) return 'offline';
  if (latencyMs === null) return 'good';
  if (latencyMs <= 55) return 'excellent';
  if (latencyMs <= 120) return 'good';
  if (latencyMs <= 220) return 'fair';
  return 'poor';
}

/**
 * Pure validator enforcing multiplayer start rules:
 * - Minimum 2 connected players required (no solo launch in multiplayer)
 * - Every non-host player must be Ready
 * - PvP and CTF modes require at least 2 distinct teams
 */
export function validateMultiplayerStart(room: RoomData | null): MultiplayerStartValidation {
  if (!room) {
    return { canStart: false, reason: 'Aucun salon actif.' };
  }

  const activePlayers = room.players.filter((p) => p.isConnected !== false);
  if (activePlayers.length < 2) {
    return {
      canStart: false,
      reason: 'Minimum 2 joueurs requis pour lancer en multijoueur.',
    };
  }

  const unreadyGuests = activePlayers.filter((p) => !p.isHost && !p.isReady);
  if (unreadyGuests.length > 0) {
    return {
      canStart: false,
      reason: `En attente que tous les joueurs soient prêts (${activePlayers.length - unreadyGuests.length}/${activePlayers.length}).`,
    };
  }

  if (room.config.mode === 'pvp' || room.config.mode === 'ctf') {
    const distinctTeams = new Set(activePlayers.map((p) => p.team));
    if (distinctTeams.size < 2) {
      return {
        canStart: false,
        reason: 'Choisissez au moins 2 équipes différentes pour ce mode.',
      };
    }
  }

  return { canStart: true };
}

/**
 * Returns true only when hosted on a real HTTP/HTTPS web origin (not Electron file:// or Capacitor Android shell).
 */
export function canUseSameOriginWsRelay(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.host;
  if (proto !== 'http:' && proto !== 'https:') return false;
  if (!host) return false;
  // Electron packaged build or Capacitor mobile WebView has no same-origin multiplayer backend
  if (Boolean((window as any).antDesktop?.isDesktop)) return false;
  if (Boolean((window as any).Capacitor?.isNativePlatform?.())) return false;
  return true;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private peer: Peer | null = null;

  // Host role: connections to remote guests (keyed by peerId)
  private hostConnections: Map<string, DataConnection> = new Map();
  private hostPeerLastSeen: Map<string, number> = new Map();
  private hostGraceTimers: Map<string, any> = new Map();
  private hostCollisionRetries: number = 0;

  // Guest role: connection to host
  private guestHostConn: DataConnection | null = null;
  private lastPongAt: number = 0;
  private forceTurnRelay: boolean = false;

  private listeners: Map<string, Set<EventListener>> = new Map();
  private seenMessageIds: Set<string> = new Set();
  private pendingMessages: Array<{ type: string; payload: any; msgId: string }> = [];

  public myPlayerId: string | null = null;
  public currentRoom: RoomData | null = null;
  public availableRooms: RoomSummary[] = [];
  public isConnected: boolean = false;
  public p2pConnected: boolean = false;
  public transportType: TransportType = 'p2p_ready';
  public connectionPhase: ConnectionPhase = 'p2p_ready';
  public isHostRole: boolean = false;
  public latencyMs: number | null = null;
  public usingTurn: boolean = false;
  public reconnectAttempt: number = 0;

  private reconnectToken: string;
  private hostRoomPasswordRaw: string = '';
  private lastJoinInfo: { roomCode: string; pseudo: string; passwordHash?: string } | null = null;
  private wsReconnectTimer: any = null;
  private p2pReconnectTimer: any = null;
  private wsFallbackTimer: any = null;
  private connectWatchdogTimer: any = null;
  private roomRefreshInterval: any = null;
  private heartbeatInterval: any = null;

  constructor() {
    this.reconnectToken = `tok_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    if (typeof window !== 'undefined') {
      if (canUseSameOriginWsRelay()) {
        this.initWebSocket();
        this.startRoomPolling();
      } else {
        this.transportType = 'p2p_ready';
        this.connectionPhase = 'p2p_ready';
      }
      this.startHeartbeat();
    }
  }

  public getNetworkStats(): NetworkStats {
    const canBrowse = canUseSameOriginWsRelay();
    const activeConnected =
      this.p2pConnected || this.isConnected || this.transportType === 'p2p_ready';
    return {
      transport: this.transportType,
      phase: this.connectionPhase,
      latencyMs: this.latencyMs,
      quality: classifyConnectionQuality(this.latencyMs, activeConnected),
      peerCount: this.isHostRole
        ? this.hostConnections.size
        : this.p2pConnected
        ? 1
        : 0,
      reconnectAttempt: this.reconnectAttempt,
      usingTurn: this.usingTurn,
      relayForced: this.forceTurnRelay,
      canBrowsePublicRooms: canBrowse,
    };
  }

  private emitNetworkStats() {
    this.emit('network_stats', this.getNetworkStats());
  }

  private createMsgId(): string {
    return `${this.myPlayerId || 'local'}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  }

  private clearConnectWatchdog() {
    if (this.connectWatchdogTimer) {
      clearTimeout(this.connectWatchdogTimer);
      this.connectWatchdogTimer = null;
    }
  }

  /**
   * Deduplicates messages received across WebRTC and WebSocket transports
   */
  public markMessageSeen(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenMessageIds.has(msgId)) return true;
    this.seenMessageIds.add(msgId);
    if (this.seenMessageIds.size > 500) {
      const first = this.seenMessageIds.values().next().value;
      if (first) this.seenMessageIds.delete(first);
    }
    return false;
  }

  // ========================================================
  // 1. OPTIONAL SAME-ORIGIN WEBSOCKET DISCOVERY (WEB ONLY)
  // ========================================================
  private initWebSocket() {
    if (!canUseSameOriginWsRelay()) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        if (!this.p2pConnected && this.transportType !== 'reconnecting' && this.transportType !== 'connecting') {
          this.transportType = 'websocket';
          this.connectionPhase = 'p2p_ready';
        }
        this.emit('connection_changed', true);
        this.emitNetworkStats();
        this.getRooms();
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'ROOMS_LIST') {
            this.availableRooms = data.payload;
            this.emit('rooms_updated', data.payload);
            return;
          }
          if (this.p2pConnected && data.type !== 'ERROR') {
            if (data.msgId && this.markMessageSeen(data.msgId)) return;
            if (data.type === 'ROOM_JOINED' || data.type === 'ROOM_UPDATED') return;
          }
          if (data.msgId && this.markMessageSeen(data.msgId)) return;
          this.handleIncomingMessage(data.type, data.payload, 'ws');
        } catch (e) {
          console.error('Failed to parse WS message:', e);
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        if (!this.p2pConnected && this.transportType !== 'reconnecting' && this.transportType !== 'connecting') {
          this.transportType = 'p2p_ready';
          this.connectionPhase = 'p2p_ready';
        }
        this.emit('connection_changed', this.p2pConnected);
        this.emitNetworkStats();
        if (!this.wsReconnectTimer && canUseSameOriginWsRelay()) {
          this.wsReconnectTimer = setTimeout(() => {
            this.wsReconnectTimer = null;
            this.initWebSocket();
          }, 5000);
        }
      };

      this.ws.onerror = () => {
        this.isConnected = false;
      };
    } catch {
      // Rely purely on WebRTC P2P
    }
  }

  private startRoomPolling() {
    if (!canUseSameOriginWsRelay()) return;
    this.fetchRoomsHttp();
    if (!this.roomRefreshInterval) {
      this.roomRefreshInterval = setInterval(() => {
        this.fetchRoomsHttp();
      }, 6000);
    }
  }

  private async fetchRoomsHttp() {
    if (!canUseSameOriginWsRelay()) return;
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          this.availableRooms = list;
          this.emit('rooms_updated', list);
        }
      }
    } catch {
      // ignore offline HTTP errors
    }
  }

  // ========================================================
  // 2. HEARTBEAT (PING/PONG) & ICE HEALTH MONITOR
  // ========================================================
  private startHeartbeat() {
    if (this.heartbeatInterval) return;
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();

      if (this.isHostRole) {
        for (const [peerId, conn] of this.hostConnections.entries()) {
          const lastSeen = this.hostPeerLastSeen.get(peerId) || now;
          if (now - lastSeen > HEARTBEAT_TIMEOUT_MS * 2) {
            try { conn.close(); } catch {}
            this.hostConnections.delete(peerId);
            this.hostPeerLastSeen.delete(peerId);
            continue;
          }
          if (conn.open) {
            try {
              conn.send({ type: 'PING', payload: { ts: now } });
            } catch {}
          }
        }
        // Keep signaling channel alive for new/reconnecting guests
        if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
          try { this.peer.reconnect(); } catch {}
        }
        this.emitNetworkStats();
      } else if (this.guestHostConn && this.guestHostConn.open) {
        if (this.lastPongAt > 0 && now - this.lastPongAt > HEARTBEAT_TIMEOUT_MS) {
          this.scheduleGuestReconnect(false);
          return;
        }
        try {
          this.guestHostConn.send({ type: 'PING', payload: { ts: now } });
        } catch {}
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  private attachIceStateMonitor(conn: DataConnection, isGuest: boolean) {
    try {
      const pc: RTCPeerConnection | undefined = (conn as any).peerConnection;
      if (!pc) return;

      const handleIceChange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          this.inspectIceCandidateType(conn);
        } else if (state === 'disconnected') {
          // Proactively attempt ICE restart before declaring the link dead
          if (typeof pc.restartIce === 'function') {
            try { pc.restartIce(); } catch {}
          }
        } else if (state === 'failed') {
          if (isGuest && this.lastJoinInfo) {
            // Escalate directly to TURN relay if direct ICE failed
            this.scheduleGuestReconnect(true);
          }
        }
      };

      pc.addEventListener?.('iceconnectionstatechange', handleIceChange);
    } catch {
      // ignore if browser hides underlying peerConnection
    }
  }

  private inspectIceCandidateType(conn: DataConnection) {
    try {
      const pc: RTCPeerConnection | undefined = (conn as any).peerConnection;
      if (!pc || typeof pc.getStats !== 'function') return;
      pc.getStats().then((stats) => {
        stats.forEach((report: any) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            if (typeof report.currentRoundTripTime === 'number' && this.latencyMs === null) {
              this.latencyMs = Math.max(1, Math.round(report.currentRoundTripTime * 1000));
            }
            const localCand = stats.get(report.localCandidateId) as any;
            const remoteCand = stats.get(report.remoteCandidateId) as any;
            if (localCand?.candidateType === 'relay' || remoteCand?.candidateType === 'relay') {
              this.usingTurn = true;
            }
          }
        });
        this.emitNetworkStats();
      }).catch(() => {});
    } catch {}
  }

  private flushPendingMessages() {
    if (this.pendingMessages.length === 0) return;
    const queue = [...this.pendingMessages];
    this.pendingMessages = [];
    for (const item of queue) {
      if (this.isHostRole) {
        this.broadcastP2P(item);
      } else if (this.guestHostConn?.open) {
        try {
          this.guestHostConn.send(item);
        } catch {
          this.pendingMessages.push(item);
        }
      }
    }
  }

  // ========================================================
  // 3. WEBRTC DIRECT PEER-TO-PEER (STUN + TURN + AUTO-RELAY)
  // ========================================================

  /**
   * HOST: Creates a globally-accessible WebRTC room with collision-safe short code
   */
  public async createRoom(
    pseudo: string,
    roomName?: string,
    mode: GameMode = 'waves',
    waveLimit = 10,
    flagScoreLimit = 3,
    password = ''
  ) {
    const roomId = generateShortRoomCode();
    const playerId = `p_host_${Date.now()}`;
    const cleanPseudo = pseudo.trim().slice(0, 16) || 'Hôte Fourmi';
    const trimmedPassword = String(password || '').trim().slice(0, 32);
    const passwordHash = trimmedPassword ? await hashRoomPassword(roomId, trimmedPassword) : '';
    const hasPassword = passwordHash.length === 64;
    this.hostRoomPasswordRaw = trimmedPassword;

    this.myPlayerId = playerId;
    this.isHostRole = true;
    this.reconnectAttempt = 0;
    this.hostCollisionRetries = 0;
    this.usingTurn = false;
    this.forceTurnRelay = false;
    this.latencyMs = 0;
    this.lastJoinInfo = null;

    const config: RoomConfig = {
      mode,
      waveLimit,
      flagScoreLimit,
      mapSeed: Math.floor(Math.random() * 1000000),
      initialFood: 250,
    };

    const hostPlayer: LobbyPlayer = {
      id: playerId,
      pseudo: cleanPseudo,
      team: 'red',
      color: TEAM_COLORS.red,
      isHost: true,
      isReady: true,
      isConnected: true,
      queenType: 'standard',
      pingMs: 0,
      reconnectToken: this.reconnectToken,
    };

    this.currentRoom = {
      id: roomId,
      name: (roomName || '').trim() || `Colonie de ${cleanPseudo}`,
      hostId: playerId,
      config,
      status: 'lobby',
      players: [hostPlayer],
      hasPassword,
      passwordHash,
      chat: [
        {
          id: `msg_sys_${Date.now()}`,
          sender: 'Système P2P',
          text: hasPassword
            ? `Salon protégé par mot de passe ouvert ! Code : ${roomId}. Partagez le code ou invitez vos amis.`
            : `Salon ouvert ! Code : ${roomId}. Partagez ce code à vos amis (2 joueurs minimum pour lancer).`,
          time: Date.now(),
          system: true,
        },
      ],
      createdAt: Date.now(),
      ctfState:
        mode === 'ctf'
          ? {
              flagCarrierId: null,
              flagCarrierTeam: null,
              flagPos: { x: 1200, y: 960 },
              scores: { red: 0, blue: 0, green: 0, purple: 0 },
            }
          : undefined,
    };

    // Best-effort same-origin HTTP/WS directory registration (web only)
    if (canUseSameOriginWsRelay()) {
      fetch('/api/rooms/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: roomId,
          name: this.currentRoom.name,
          hostName: cleanPseudo,
          mode,
          waveLimit,
          flagScoreLimit,
        }),
      }).catch(() => {});
      this.sendWs('CREATE_ROOM', {
        roomId,
        playerId,
        pseudo: cleanPseudo,
        roomName: this.currentRoom.name,
        mode,
        waveLimit,
        flagScoreLimit,
      });
    }

    this.openHostPeer(roomId);

    this.emit('room_joined', { room: this.currentRoom, playerId });
    this.emitNetworkStats();
  }

  private openHostPeer(roomId: string) {
    this.cleanupPeer();
    if (typeof window === 'undefined') return;

    const peerId = formatP2PPeerId(roomId);
    try {
      this.transportType = 'connecting';
      this.connectionPhase = 'signaling';
      this.emitNetworkStats();

      this.peer = new Peer(peerId, {
        pingInterval: PEER_KEEPALIVE_MS,
        config: {
          iceServers: PEER_ICE_SERVERS,
          iceCandidatePoolSize: 10,
          iceTransportPolicy: 'all',
        },
        debug: 1,
      });

      this.peer.on('open', () => {
        this.p2pConnected = true;
        this.transportType = 'webrtc';
        this.connectionPhase = 'connected';
        this.reconnectAttempt = 0;
        this.hostCollisionRetries = 0;
        this.emit('connection_changed', true);
        this.emitNetworkStats();
      });

      this.peer.on('connection', (conn) => {
        this.setupHostConnection(conn);
      });

      this.peer.on('disconnected', () => {
        if (this.peer && !this.peer.destroyed) {
          this.connectionPhase = 'reconnecting';
          this.emitNetworkStats();
          setTimeout(() => {
            try { this.peer?.reconnect(); } catch {}
          }, 1500);
        }
      });

      this.peer.on('error', (err: any) => {
        console.warn('[P2P WebRTC Host Error]:', err);
        if (err?.type === 'unavailable-id' && this.currentRoom && this.hostCollisionRetries < 4) {
          // Automatic collision recovery with a fresh 5-char code
          this.hostCollisionRetries++;
          const freshCode = generateShortRoomCode();
          this.currentRoom.id = freshCode;
          if (this.hostRoomPasswordRaw) {
            void hashRoomPassword(freshCode, this.hostRoomPasswordRaw).then((nextHash) => {
              if (this.currentRoom && this.currentRoom.id === freshCode) {
                this.currentRoom.passwordHash = nextHash;
                this.currentRoom.hasPassword = nextHash.length === 64;
                this.emit('room_updated', { ...this.currentRoom });
              }
            });
          }
          this.currentRoom.chat.push({
            id: `msg_sys_${Date.now()}`,
            sender: 'Système P2P',
            text: `Nouveau code salon attribué automatiquement : ${freshCode}`,
            time: Date.now(),
            system: true,
          });
          this.emit('room_updated', { ...this.currentRoom });
          this.openHostPeer(freshCode);
          return;
        }

        if (err?.type === 'network' || err?.type === 'server-error' || err?.type === 'socket-error') {
          this.connectionPhase = 'reconnecting';
          this.emitNetworkStats();
          setTimeout(() => {
            try {
              if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
                this.peer.reconnect();
              }
            } catch {}
          }, 2200);
        }
      });
    } catch (e) {
      console.error('[P2P WebRTC] Failed to initialize Host peer:', e);
      this.connectionPhase = 'error';
      this.emitNetworkStats();
    }
  }

  /**
   * Setup incoming WebRTC DataConnection on the Host
   */
  private setupHostConnection(conn: DataConnection) {
    this.hostConnections.set(conn.peer, conn);
    this.hostPeerLastSeen.set(conn.peer, Date.now());
    this.attachIceStateMonitor(conn, false);

    conn.on('open', () => {
      this.p2pConnected = true;
      this.transportType = 'webrtc';
      this.connectionPhase = 'connected';
      this.hostPeerLastSeen.set(conn.peer, Date.now());
      this.inspectIceCandidateType(conn);
      this.emit('connection_changed', true);
      this.emitNetworkStats();
    });

    conn.on('data', (data: any) => {
      if (!data || typeof data !== 'object') return;
      this.hostPeerLastSeen.set(conn.peer, Date.now());

      if (data.type === 'PING') {
        try {
          conn.send({ type: 'PONG', payload: { ts: data.payload?.ts } });
        } catch {}
        return;
      }
      if (data.type === 'PONG') {
        if (typeof data.payload?.ts === 'number') {
          const rtt = Math.max(1, Date.now() - data.payload.ts);
          const p = this.currentRoom?.players.find((pl) => pl.id === conn.peer);
          if (p) p.pingMs = rtt;
          this.latencyMs = rtt;
          this.emitNetworkStats();
        }
        return;
      }

      if (data.msgId && this.markMessageSeen(data.msgId)) return;
      this.handleHostReceivedData(conn, data.type, data.payload);
    });

    conn.on('close', () => {
      this.hostConnections.delete(conn.peer);
      this.hostPeerLastSeen.delete(conn.peer);

      if (this.currentRoom) {
        const leaving = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (leaving) {
          if (this.currentRoom.status === 'playing') {
            // Mid-match grace period: keep player slot alive so auto-reconnect seamlessly restores them
            leaving.isConnected = false;
            const graceKey = leaving.reconnectToken || leaving.id;
            if (this.hostGraceTimers.has(graceKey)) {
              clearTimeout(this.hostGraceTimers.get(graceKey));
            }
            const timer = setTimeout(() => {
              this.hostGraceTimers.delete(graceKey);
              if (!this.currentRoom) return;
              const stillOffline = this.currentRoom.players.find(
                (p) => (p.reconnectToken || p.id) === graceKey && p.isConnected === false
              );
              if (stillOffline) {
                this.currentRoom.players = this.currentRoom.players.filter((p) => p !== stillOffline);
                this.broadcastP2P({
                  type: 'ROOM_UPDATED',
                  payload: { room: this.currentRoom },
                  msgId: this.createMsgId(),
                });
                this.emit('room_updated', this.currentRoom);
              }
            }, IN_GAME_DISCONNECT_GRACE_MS);
            this.hostGraceTimers.set(graceKey, timer);

            this.broadcastP2P({
              type: 'ROOM_UPDATED',
              payload: { room: this.currentRoom },
              msgId: this.createMsgId(),
            });
            this.emit('room_updated', this.currentRoom);
          } else {
            this.currentRoom.players = this.currentRoom.players.filter((p) => p.id !== conn.peer);
            this.currentRoom.chat.push({
              id: `msg_sys_${Date.now()}`,
              sender: 'Système P2P',
              text: `${leaving.pseudo} a quitté le salon.`,
              time: Date.now(),
              system: true,
            });
            this.broadcastP2P({
              type: 'ROOM_UPDATED',
              payload: { room: this.currentRoom },
              msgId: this.createMsgId(),
            });
            this.emit('room_updated', this.currentRoom);
          }
        }
      }
      this.emitNetworkStats();
    });

    conn.on('error', (err) => {
      console.warn(`[P2P WebRTC] Guest connection error (${conn.peer}):`, err);
    });
  }

  /**
   * Host processes actions sent by remote guests (idempotent)
   */
  public handleHostReceivedData(conn: Pick<DataConnection, 'peer' | 'send'>, type: string, payload: any) {
    if (!this.currentRoom) return;

    switch (type) {
      case 'JOIN_REQUEST': {
        const guestId = conn.peer;
        const incomingToken = payload?.reconnectToken as string | undefined;

        // Idempotent check: reuse existing slot if player reconnected with same ID or reconnectToken
        const existing = this.currentRoom.players.find(
          (p) => p.id === guestId || (incomingToken && p.reconnectToken === incomingToken)
        );

        if (existing) {
          const oldId = existing.id;
          const graceKey = existing.reconnectToken || oldId;
          if (this.hostGraceTimers.has(graceKey)) {
            clearTimeout(this.hostGraceTimers.get(graceKey));
            this.hostGraceTimers.delete(graceKey);
          }
          if (oldId !== guestId && this.hostConnections.has(oldId)) {
            this.hostConnections.delete(oldId);
          }
          existing.id = guestId;
          existing.isConnected = true;
          if (payload?.pseudo) {
            existing.pseudo = String(payload.pseudo).trim().substring(0, 16) || existing.pseudo;
          }

          conn.send({
            type: 'ROOM_JOINED',
            payload: { room: this.currentRoom, playerId: guestId },
            msgId: this.createMsgId(),
          });

          if (this.currentRoom.status === 'playing') {
            this.emit('peer_reconnected', { playerId: guestId, team: existing.team, pseudo: existing.pseudo });
          }

          this.broadcastP2P({
            type: 'ROOM_UPDATED',
            payload: { room: this.currentRoom },
            msgId: this.createMsgId(),
          });
          this.emit('room_updated', this.currentRoom);
          return;
        }

        if (this.currentRoom.hasPassword && this.currentRoom.passwordHash) {
          const suppliedHash = typeof payload?.passwordHash === 'string' ? payload.passwordHash : '';
          if (suppliedHash !== this.currentRoom.passwordHash) {
            conn.send({
              type: 'ERROR',
              payload: { message: 'Mot de passe du salon requis ou incorrect.' },
            });
            return;
          }
        }

        if (this.currentRoom.status === 'playing') {
          conn.send({
            type: 'ERROR',
            payload: { message: 'Cette partie a déjà commencé.' },
          });
          return;
        }

        if (this.currentRoom.players.length >= 4) {
          conn.send({
            type: 'ERROR',
            payload: { message: 'Le salon est complet (4/4 joueurs).' },
          });
          return;
        }

        const assignedTeams: ('red' | 'blue' | 'green' | 'purple')[] = ['blue', 'green', 'purple', 'red'];
        const existingTeams = new Set(this.currentRoom.players.map((p) => p.team));
        const freeTeam = assignedTeams.find((t) => !existingTeams.has(t)) || 'blue';

        const newPlayer: LobbyPlayer = {
          id: guestId,
          pseudo: (payload?.pseudo || 'Fourmi Distante').trim().substring(0, 16),
          team: freeTeam,
          color: TEAM_COLORS[freeTeam] || '#3b82f6',
          isHost: false,
          isReady: false,
          isConnected: true,
          queenType: 'standard',
          reconnectToken: incomingToken,
        };

        this.currentRoom.players.push(newPlayer);
        this.currentRoom.chat.push({
          id: `msg_sys_${Date.now()}`,
          sender: 'Système P2P',
          text: `${newPlayer.pseudo} a rejoint le salon en P2P direct !`,
          time: Date.now(),
          system: true,
        });

        conn.send({
          type: 'ROOM_JOINED',
          payload: { room: this.currentRoom, playerId: guestId },
          msgId: this.createMsgId(),
        });

        this.broadcastP2P({
          type: 'ROOM_UPDATED',
          payload: { room: this.currentRoom },
          msgId: this.createMsgId(),
        });
        this.emit('room_updated', this.currentRoom);
        break;
      }

      case 'SET_PSEUDO': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        const nextPseudo = String(payload?.pseudo || '').trim().substring(0, 16);
        if (player && nextPseudo.length >= 2) {
          player.pseudo = nextPseudo;
          this.broadcastP2P({
            type: 'ROOM_UPDATED',
            payload: { room: this.currentRoom },
            msgId: this.createMsgId(),
          });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SET_READY': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player) {
          player.isReady = typeof payload?.isReady === 'boolean' ? payload.isReady : !player.isReady;
          this.broadcastP2P({
            type: 'ROOM_UPDATED',
            payload: { room: this.currentRoom },
            msgId: this.createMsgId(),
          });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SET_TEAM': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player && payload?.team && TEAM_COLORS[payload.team]) {
          player.team = payload.team;
          player.color = TEAM_COLORS[payload.team];
          this.broadcastP2P({
            type: 'ROOM_UPDATED',
            payload: { room: this.currentRoom },
            msgId: this.createMsgId(),
          });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SET_QUEEN': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player && (payload?.queenType === 'standard' || payload?.queenType === 'fire')) {
          player.queenType = payload.queenType;
          this.broadcastP2P({
            type: 'ROOM_UPDATED',
            payload: { room: this.currentRoom },
            msgId: this.createMsgId(),
          });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SEND_CHAT': {
        const text = (payload?.text || '').trim().substring(0, 200);
        if (!text) return;
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        const msg: ChatMessage = {
          id: `msg_${Date.now()}_${Math.random()}`,
          sender: player?.pseudo || 'Joueur',
          text,
          time: Date.now(),
        };
        this.currentRoom.chat.push(msg);
        if (this.currentRoom.chat.length > 80) this.currentRoom.chat.shift();
        this.broadcastP2P({ type: 'CHAT_MESSAGE', payload: msg, msgId: this.createMsgId() });
        this.emit('chat_message', msg);
        break;
      }

      case 'PEER_ACTION': {
        const enriched = { senderId: conn.peer, ...payload };
        this.broadcastP2P({ type: 'PEER_ACTION', payload: enriched, msgId: this.createMsgId() }, conn.peer);
        this.emit('peer_action', enriched);
        break;
      }

      case 'PEER_SYNC': {
        const enriched = { senderId: conn.peer, ...payload };
        this.broadcastP2P({ type: 'PEER_SYNC', payload: enriched }, conn.peer);
        this.emit('peer_sync', enriched);
        break;
      }

      case 'STATE_SNAPSHOT_REQUEST': {
        this.emit('peer_reconnected', { playerId: conn.peer });
        break;
      }

      case 'CTF_EVENT': {
        if (this.currentRoom.ctfState && payload?.action === 'score') {
          this.currentRoom.ctfState.scores[payload.team] =
            (this.currentRoom.ctfState.scores[payload.team] || 0) + 1;
          this.currentRoom.ctfState.flagPos = { x: 1200, y: 960 };
          this.currentRoom.ctfState.flagCarrierId = null;
        }
        this.broadcastP2P({ type: 'CTF_EVENT', payload, msgId: this.createMsgId() });
        this.emit('ctf_event', payload);
        break;
      }
    }
  }

  /**
   * Broadcast a message to all connected peers over WebRTC DataChannel
   */
  private broadcastP2P(message: { type: string; payload: any; msgId?: string }, excludePeerId?: string) {
    for (const [peerId, conn] of this.hostConnections.entries()) {
      if (peerId !== excludePeerId && conn.open) {
        try {
          conn.send(message);
        } catch (e) {
          console.error('[P2P Broadcast error]:', e);
        }
      }
    }
  }

  /**
   * CLIENT: Joins a room by short code or URL with 2-stage STUN -> Forced TURN Relay failover
   */
  public async joinRoom(
    roomCode: string,
    pseudo: string,
    isAutoReconnect: boolean = false,
    useForcedRelay: boolean = false,
    passwordAuth?: { password?: string; passwordHash?: string }
  ) {
    const cleanCode = normalizeRoomCode(roomCode);
    if (!cleanCode) {
      this.emit('error', 'Veuillez saisir un code de salon valide.');
      return;
    }

    const resolvedPasswordHash =
      passwordAuth?.passwordHash && /^[a-f0-9]{64}$/.test(passwordAuth.passwordHash)
        ? passwordAuth.passwordHash
        : passwordAuth?.password
        ? await hashRoomPassword(cleanCode, passwordAuth.password)
        : isAutoReconnect
        ? this.lastJoinInfo?.passwordHash || ''
        : '';

    const cleanPseudo = pseudo.trim().slice(0, 16) || 'Fourmi';
    const targetPeerId = formatP2PPeerId(cleanCode);
    const guestPeerId = `ant-guest-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    this.myPlayerId = guestPeerId;
    this.isHostRole = false;
    this.lastJoinInfo = { roomCode: cleanCode, pseudo: cleanPseudo, passwordHash: resolvedPasswordHash };
    this.forceTurnRelay = useForcedRelay;

    if (!isAutoReconnect) {
      this.reconnectAttempt = 0;
      this.usingTurn = useForcedRelay;
      this.latencyMs = null;
    }

    this.transportType = isAutoReconnect ? 'reconnecting' : 'connecting';
    this.connectionPhase = useForcedRelay ? 'ice_relay' : 'signaling';
    this.emitNetworkStats();

    if (this.wsFallbackTimer) {
      clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }
    this.clearConnectWatchdog();
    this.cleanupPeer();

    if (typeof window !== 'undefined') {
      try {
        this.peer = new Peer(guestPeerId, {
          pingInterval: PEER_KEEPALIVE_MS,
          config: {
            iceServers: PEER_ICE_SERVERS,
            iceCandidatePoolSize: 10,
            iceTransportPolicy: useForcedRelay ? 'relay' : 'all',
          },
          debug: 1,
        });

        // Connect watchdog: if STUN/ICE stalls behind symmetric NAT/4G, escalate automatically to forced TURN relay
        this.connectWatchdogTimer = setTimeout(() => {
          if (this.p2pConnected) return;
          if (!this.forceTurnRelay) {
            console.log('[P2P WebRTC] Direct ICE timed out, escalating automatically to TURN relay...');
            this.usingTurn = true;
            this.joinRoom(cleanCode, cleanPseudo, true, true);
          } else if (this.reconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
            this.scheduleGuestReconnect(true);
          } else {
            this.transportType = 'p2p_ready';
            this.connectionPhase = 'error';
            this.emitNetworkStats();
            this.emit(
              'error',
              `Impossible de joindre le salon "${cleanCode}". Vérifiez le code et que l'hôte a toujours le salon ouvert.`
            );
          }
        }, JOIN_CONNECT_TIMEOUT_MS);

        // Optional same-origin WS fallback (web only)
        if (canUseSameOriginWsRelay()) {
          this.wsFallbackTimer = setTimeout(() => {
            if (!this.p2pConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.sendWs('JOIN_ROOM', { roomId: cleanCode, pseudo: cleanPseudo });
            }
          }, 4500);
        }

        this.peer.on('open', () => {
          if (!this.peer) return;
          this.connectionPhase = useForcedRelay ? 'ice_relay' : 'ice_direct';
          this.emitNetworkStats();

          const conn = this.peer.connect(targetPeerId, {
            reliable: true,
            serialization: 'json',
          });
          this.guestHostConn = conn;
          this.attachIceStateMonitor(conn, true);

          conn.on('open', () => {
            this.clearConnectWatchdog();
            if (this.wsFallbackTimer) {
              clearTimeout(this.wsFallbackTimer);
              this.wsFallbackTimer = null;
            }
            this.p2pConnected = true;
            this.transportType = 'webrtc';
            this.connectionPhase = 'connected';
            this.reconnectAttempt = 0;
            this.lastPongAt = Date.now();
            if (useForcedRelay) this.usingTurn = true;
            this.inspectIceCandidateType(conn);
            this.emit('connection_changed', true);
            this.emitNetworkStats();

            conn.send({
              type: 'JOIN_REQUEST',
              payload: {
                pseudo: cleanPseudo,
                reconnectToken: this.reconnectToken,
                passwordHash: resolvedPasswordHash,
              },
              msgId: this.createMsgId(),
            });
            if (this.currentRoom?.status === 'playing') {
              conn.send({
                type: 'STATE_SNAPSHOT_REQUEST',
                payload: { reconnectToken: this.reconnectToken },
                msgId: this.createMsgId(),
              });
            }
            this.flushPendingMessages();
          });

          conn.on('data', (data: any) => {
            if (!data || typeof data !== 'object') return;
            this.lastPongAt = Date.now();

            if (data.type === 'PING') {
              try {
                conn.send({ type: 'PONG', payload: { ts: data.payload?.ts } });
              } catch {}
              return;
            }
            if (data.type === 'PONG') {
              if (typeof data.payload?.ts === 'number') {
                this.latencyMs = Math.max(1, Date.now() - data.payload.ts);
                this.emitNetworkStats();
              }
              return;
            }

            if (data.msgId && this.markMessageSeen(data.msgId)) return;
            this.handleIncomingMessage(data.type, data.payload, 'webrtc');
          });

          conn.on('close', () => {
            this.clearConnectWatchdog();
            this.p2pConnected = false;
            this.latencyMs = null;
            this.emit('connection_changed', this.isConnected);
            if (this.lastJoinInfo && this.currentRoom) {
              this.scheduleGuestReconnect(this.forceTurnRelay);
            } else {
              this.transportType = this.isConnected ? 'websocket' : 'p2p_ready';
              this.connectionPhase = 'p2p_ready';
              this.emitNetworkStats();
            }
          });

          conn.on('error', (err) => {
            console.warn('[P2P WebRTC Guest Conn Error]:', err);
          });
        });

        this.peer.on('disconnected', () => {
          if (this.peer && !this.peer.destroyed) {
            setTimeout(() => {
              try { this.peer?.reconnect(); } catch {}
            }, 1500);
          }
        });

        this.peer.on('error', (err: any) => {
          console.warn('[P2P WebRTC Guest Error]:', err);
          if (err?.type === 'peer-unavailable') {
            this.clearConnectWatchdog();
            if (this.wsFallbackTimer) {
              clearTimeout(this.wsFallbackTimer);
              this.wsFallbackTimer = null;
            }
            if (canUseSameOriginWsRelay() && this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.sendWs('JOIN_ROOM', { roomId: cleanCode, pseudo: cleanPseudo });
            } else if (!isAutoReconnect) {
              this.transportType = 'p2p_ready';
              this.connectionPhase = 'error';
              this.emitNetworkStats();
              this.emit(
                'error',
                `Salon "${cleanCode}" introuvable. Vérifiez le code ou que l'hôte a bien ouvert la partie.`
              );
            } else {
              this.scheduleGuestReconnect(this.forceTurnRelay);
            }
          } else if (err?.type === 'network' || err?.type === 'server-error' || err?.type === 'socket-error') {
            this.scheduleGuestReconnect(true);
          }
        });
      } catch (e) {
        console.error('[P2P WebRTC] Failed to initialize Guest peer:', e);
        this.clearConnectWatchdog();
        this.connectionPhase = 'error';
        this.emitNetworkStats();
      }
    }
  }

  private scheduleGuestReconnect(preferRelay: boolean = false) {
    if (!this.lastJoinInfo || this.isHostRole) return;
    if (this.p2pReconnectTimer) return;
    if (this.reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      this.transportType = this.isConnected ? 'websocket' : 'disconnected';
      this.connectionPhase = 'error';
      this.emitNetworkStats();
      this.emit('error', 'Connexion P2P interrompue. Cliquez sur « Reconnecter » pour réessayer.');
      return;
    }

    this.reconnectAttempt++;
    // Automatically enable TURN relay from attempt #2 onward for bulletproof NAT traversal
    const nextRelay = preferRelay || this.reconnectAttempt >= 2;
    this.forceTurnRelay = nextRelay;
    this.transportType = 'reconnecting';
    this.connectionPhase = nextRelay ? 'ice_relay' : 'reconnecting';
    this.emitNetworkStats();

    const backoffMs = Math.min(6000, 1000 * Math.pow(1.5, this.reconnectAttempt - 1));
    this.p2pReconnectTimer = setTimeout(() => {
      this.p2pReconnectTimer = null;
      if (this.lastJoinInfo && !this.p2pConnected) {
        this.joinRoom(this.lastJoinInfo.roomCode, this.lastJoinInfo.pseudo, true, nextRelay);
      }
    }, backoffMs);
  }

  /**
   * Manual reconnect trigger from Lobby UI
   */
  public reconnectNow() {
    this.reconnectAttempt = 0;
    this.clearConnectWatchdog();
    if (this.p2pReconnectTimer) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
    if (this.isHostRole) {
      if (this.peer && !this.peer.destroyed) {
        if (this.peer.disconnected) {
          try { this.peer.reconnect(); } catch {}
        }
      } else if (this.currentRoom) {
        this.openHostPeer(this.currentRoom.id);
      }
      if (canUseSameOriginWsRelay() && !this.isConnected) this.initWebSocket();
      this.emitNetworkStats();
    } else if (this.lastJoinInfo) {
      // Alternate direct vs relay cleanly on manual retry
      this.joinRoom(
        this.lastJoinInfo.roomCode,
        this.lastJoinInfo.pseudo,
        true,
        !this.forceTurnRelay
      );
    } else if (canUseSameOriginWsRelay()) {
      this.initWebSocket();
    } else {
      this.transportType = 'p2p_ready';
      this.connectionPhase = 'p2p_ready';
      this.emitNetworkStats();
    }
  }

  /**
   * Process message received either from WebRTC or WebSocket
   */
  private handleIncomingMessage(type: string, payload: any, source: 'webrtc' | 'ws') {
    switch (type) {
      case 'ROOMS_LIST':
        this.availableRooms = payload;
        this.emit('rooms_updated', payload);
        break;

      case 'ROOM_JOINED': {
        this.myPlayerId = payload.playerId || this.myPlayerId;
        const incomingRoom = payload.room;
        if (source === 'ws' && this.isHostRole && this.currentRoom && incomingRoom) {
          this.currentRoom = {
            ...incomingRoom,
            hasPassword: this.currentRoom.hasPassword,
            passwordHash: this.currentRoom.passwordHash,
          };
        } else {
          this.currentRoom = incomingRoom;
        }
        if (source === 'webrtc') {
          this.p2pConnected = true;
          this.transportType = 'webrtc';
          this.connectionPhase = 'connected';
        } else if (!this.p2pConnected) {
          this.transportType = 'websocket';
          this.connectionPhase = 'connected';
        }
        if (canUseSameOriginWsRelay() && this.currentRoom?.id) {
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('room', this.currentRoom.id);
            window.history.replaceState({}, '', url.toString());
          } catch {}
        }
        this.emit('room_joined', { ...payload, room: this.currentRoom });
        this.emitNetworkStats();
        break;
      }

      case 'ROOM_UPDATED': {
        const incomingRoom = payload.room;
        if (source === 'ws' && this.isHostRole && this.currentRoom && incomingRoom) {
          this.currentRoom = {
            ...incomingRoom,
            hasPassword: this.currentRoom.hasPassword,
            passwordHash: this.currentRoom.passwordHash,
          };
        } else {
          this.currentRoom = incomingRoom;
        }
        this.emit('room_updated', this.currentRoom);
        break;
      }

      case 'CHAT_MESSAGE':
        if (this.currentRoom) {
          if (!this.currentRoom.chat.some((m) => m.id === payload.id)) {
            this.currentRoom.chat.push(payload);
            if (this.currentRoom.chat.length > 80) this.currentRoom.chat.shift();
          }
        }
        this.emit('chat_message', payload);
        break;

      case 'GAME_STARTED':
        if (this.currentRoom) {
          this.currentRoom.status = 'playing';
        }
        this.emit('game_started', payload.room);
        break;

      case 'PEER_ACTION':
        this.emit('peer_action', payload);
        break;

      case 'PEER_SYNC':
        this.emit('peer_sync', payload);
        break;

      case 'STATE_SNAPSHOT':
        this.emit('state_snapshot', payload);
        break;

      case 'CTF_EVENT':
        if (this.currentRoom && this.currentRoom.ctfState) {
          if (payload.action === 'score') {
            this.currentRoom.ctfState.scores[payload.team] =
              (this.currentRoom.ctfState.scores[payload.team] || 0) + 1;
            this.currentRoom.ctfState.flagPos = { x: 1200, y: 960 };
            this.currentRoom.ctfState.flagCarrierId = null;
          }
        }
        this.emit('ctf_event', payload);
        break;

      case 'ERROR':
        this.emit('error', payload.message);
        break;
    }
  }

  // ========================================================
  // 4. IN-LOBBY & IN-GAME ACTION SENDERS
  // ========================================================

  private sendGuestOrFallback(type: string, payload: any, bufferIfOffline: boolean = true) {
    const msgId = this.createMsgId();
    if (this.guestHostConn?.open) {
      try {
        this.guestHostConn.send({ type, payload, msgId });
        return;
      } catch {
        // fall through to buffer/WS
      }
    }
    if (this.isConnected && !this.p2pConnected) {
      this.sendWs(type, payload, msgId);
      return;
    }
    if (bufferIfOffline && this.pendingMessages.length < 50) {
      this.pendingMessages.push({ type, payload, msgId });
    }
  }

  public updatePseudo(nextPseudo: string) {
    const cleaned = nextPseudo.trim().substring(0, 16);
    if (cleaned.length < 2 || !this.currentRoom) return;

    if (this.isHostRole) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      if (me && me.pseudo !== cleaned) {
        me.pseudo = cleaned;
        this.broadcastP2P({
          type: 'ROOM_UPDATED',
          payload: { room: this.currentRoom },
          msgId: this.createMsgId(),
        });
        this.emit('room_updated', this.currentRoom);
      }
    } else {
      if (this.lastJoinInfo) this.lastJoinInfo.pseudo = cleaned;
      this.sendGuestOrFallback('SET_PSEUDO', { pseudo: cleaned });
    }
  }

  public updateConfig(config: Partial<RoomConfig>) {
    if (this.currentRoom) {
      this.currentRoom.config = { ...this.currentRoom.config, ...config };
      if (this.isHostRole) {
        const msgId = this.createMsgId();
        this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId });
        this.emit('room_updated', this.currentRoom);
      }
    }
    if (canUseSameOriginWsRelay() && (!this.p2pConnected || this.isHostRole)) {
      this.sendWs('UPDATE_CONFIG', config);
    }
  }

  public toggleReady() {
    if (this.isHostRole && this.currentRoom) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      if (me) {
        me.isReady = !me.isReady;
        this.broadcastP2P({
          type: 'ROOM_UPDATED',
          payload: { room: this.currentRoom },
          msgId: this.createMsgId(),
        });
        this.emit('room_updated', this.currentRoom);
      }
      if (this.hostConnections.size === 0) {
        this.sendWs('SET_READY', {});
      }
    } else {
      const me = this.currentRoom?.players.find((p) => p.id === this.myPlayerId);
      const nextReady = me ? !me.isReady : true;
      this.sendGuestOrFallback('SET_READY', { isReady: nextReady });
    }
  }

  public setTeam(team: 'red' | 'blue' | 'green' | 'purple') {
    if (this.isHostRole && this.currentRoom) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      if (me) {
        me.team = team;
        me.color = TEAM_COLORS[team] || '#ef4444';
        this.broadcastP2P({
          type: 'ROOM_UPDATED',
          payload: { room: this.currentRoom },
          msgId: this.createMsgId(),
        });
        this.emit('room_updated', this.currentRoom);
      }
      if (this.hostConnections.size === 0) {
        this.sendWs('SET_TEAM', { team });
      }
    } else {
      this.sendGuestOrFallback('SET_TEAM', { team });
    }
  }

  public setQueenType(queenType: QueenType) {
    if (this.isHostRole && this.currentRoom) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      if (me) {
        me.queenType = queenType;
        this.broadcastP2P({
          type: 'ROOM_UPDATED',
          payload: { room: this.currentRoom },
          msgId: this.createMsgId(),
        });
        this.emit('room_updated', this.currentRoom);
      }
      if (this.hostConnections.size === 0) {
        this.sendWs('SET_QUEEN', { queenType });
      }
    } else {
      this.sendGuestOrFallback('SET_QUEEN', { queenType });
    }
  }

  public sendChat(text: string) {
    const cleaned = text.trim().substring(0, 200);
    if (!cleaned) return;
    if (this.isHostRole && this.currentRoom) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      const msg: ChatMessage = {
        id: `msg_${Date.now()}_${Math.random()}`,
        sender: me?.pseudo || 'Hôte',
        text: cleaned,
        time: Date.now(),
      };
      this.currentRoom.chat.push(msg);
      if (this.currentRoom.chat.length > 80) this.currentRoom.chat.shift();
      this.broadcastP2P({ type: 'CHAT_MESSAGE', payload: msg, msgId: this.createMsgId() });
      this.emit('chat_message', msg);
      if (this.hostConnections.size === 0) {
        this.sendWs('SEND_CHAT', { text: cleaned });
      }
    } else {
      this.sendGuestOrFallback('SEND_CHAT', { text: cleaned });
    }
  }

  /**
   * Starts the multiplayer match only if minimum-player & team rules are met.
   */
  public startGame(): boolean {
    if (!this.isHostRole || !this.currentRoom) return false;

    const validation = validateMultiplayerStart(this.currentRoom);
    if (!validation.canStart) {
      this.emit('error', validation.reason || 'Impossible de lancer la partie.');
      return false;
    }

    this.currentRoom.status = 'playing';
    this.broadcastP2P({
      type: 'GAME_STARTED',
      payload: { room: this.currentRoom },
      msgId: this.createMsgId(),
    });
    this.emit('game_started', this.currentRoom);
    this.sendWs('START_GAME', {});
    return true;
  }

  public sendStateSnapshot(snapshot: any, targetPeerId?: string) {
    if (!this.isHostRole) return;
    const message = { type: 'STATE_SNAPSHOT', payload: snapshot, msgId: this.createMsgId() };
    if (targetPeerId) {
      const conn = this.hostConnections.get(targetPeerId);
      if (conn?.open) {
        try { conn.send(message); } catch {}
      }
    } else {
      this.broadcastP2P(message);
    }
  }

  public sendPeerAction(action: any) {
    const payload = { senderId: this.myPlayerId, ...action };
    if (this.isHostRole) {
      this.broadcastP2P({ type: 'PEER_ACTION', payload, msgId: this.createMsgId() });
      if (this.hostConnections.size === 0) {
        this.sendWs('PEER_ACTION', payload);
      }
    } else {
      this.sendGuestOrFallback('PEER_ACTION', payload, true);
    }
  }

  public sendPeerSync(syncData: any) {
    const payload = { senderId: this.myPlayerId, ...syncData };
    if (this.isHostRole) {
      this.broadcastP2P({ type: 'PEER_SYNC', payload });
      if (this.hostConnections.size === 0) {
        this.sendWs('PEER_SYNC', payload);
      }
    } else {
      this.sendGuestOrFallback('PEER_SYNC', payload, false);
    }
  }

  public sendCtfEvent(event: any) {
    if (this.isHostRole) {
      if (this.currentRoom?.ctfState && event.action === 'score') {
        this.currentRoom.ctfState.scores[event.team] =
          (this.currentRoom.ctfState.scores[event.team] || 0) + 1;
        this.currentRoom.ctfState.flagPos = { x: 1200, y: 960 };
        this.currentRoom.ctfState.flagCarrierId = null;
      }
      this.broadcastP2P({ type: 'CTF_EVENT', payload: event, msgId: this.createMsgId() });
      if (this.hostConnections.size === 0) {
        this.sendWs('CTF_EVENT', event);
      }
    } else {
      this.sendGuestOrFallback('CTF_EVENT', event, true);
    }
  }

  public sendCTFEvent(event: any) {
    this.sendCtfEvent(event);
  }

  public async setRoomPassword(password: string) {
    if (!this.isHostRole || !this.currentRoom) return;
    const trimmed = String(password || '').trim().slice(0, 32);
    this.hostRoomPasswordRaw = trimmed;
    const nextHash = trimmed ? await hashRoomPassword(this.currentRoom.id, trimmed) : '';
    this.currentRoom.passwordHash = nextHash;
    this.currentRoom.hasPassword = nextHash.length === 64;
    this.currentRoom.chat.push({
      id: `msg_sys_${Date.now()}`,
      sender: 'Système P2P',
      text: this.currentRoom.hasPassword
        ? 'Mot de passe du salon mis à jour.'
        : 'Mot de passe du salon retiré (salon ouvert).',
      time: Date.now(),
      system: true,
    });
    this.broadcastP2P({
      type: 'ROOM_UPDATED',
      payload: { room: this.currentRoom },
      msgId: this.createMsgId(),
    });
    this.emit('room_updated', { ...this.currentRoom });
  }

  public leaveRoom() {
    this.hostRoomPasswordRaw = '';
    this.lastJoinInfo = null;
    this.reconnectAttempt = 0;
    this.pendingMessages = [];
    this.forceTurnRelay = false;
    this.clearConnectWatchdog();
    if (this.p2pReconnectTimer) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
    if (this.wsFallbackTimer) {
      clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }
    this.hostGraceTimers.forEach((t) => clearTimeout(t));
    this.hostGraceTimers.clear();

    this.cleanupPeer();
    this.sendWs('LEAVE_ROOM', {});
    this.currentRoom = null;
    this.myPlayerId = null;
    this.isHostRole = false;
    this.p2pConnected = false;
    this.latencyMs = null;
    this.usingTurn = false;
    this.transportType = this.isConnected ? 'websocket' : 'p2p_ready';
    this.connectionPhase = 'p2p_ready';
    if (canUseSameOriginWsRelay() && window.location.search) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        url.searchParams.delete('join');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
      } catch {}
    }
    this.emit('room_left', null);
    this.emitNetworkStats();
  }

  private cleanupPeer() {
    try {
      this.hostConnections.forEach((conn) => {
        try { conn.close(); } catch {}
      });
      this.hostConnections.clear();
      this.hostPeerLastSeen.clear();
      if (this.guestHostConn) {
        try { this.guestHostConn.close(); } catch {}
        this.guestHostConn = null;
      }
      if (this.peer) {
        try { this.peer.destroy(); } catch {}
        this.peer = null;
      }
    } catch {
      // ignore cleanup errors
    }
  }

  public getRooms() {
    if (!canUseSameOriginWsRelay()) return;
    this.fetchRoomsHttp();
    this.sendWs('GET_ROOMS', {});
  }

  private sendWs(type: string, payload: any, msgId?: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, payload, msgId: msgId || this.createMsgId() }));
    }
  }

  // ========================================================
  // 5. EVENT EMITTER
  // ========================================================
  public on(event: string, fn: EventListener) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(fn);
    return () => this.off(event, fn);
  }

  public off(event: string, fn: EventListener) {
    this.listeners.get(event)?.delete(fn);
  }

  private emit(event: string, data: any) {
    const list = this.listeners.get(event);
    if (list) {
      for (const fn of list) {
        try {
          fn(data);
        } catch (e) {
          console.error(`Error in multiplayer listener for "${event}":`, e);
        }
      }
    }
  }
}

export const multiplayer = new MultiplayerClient();
