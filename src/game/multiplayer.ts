/**
 * Ant Colony - StarCraft II Arcade Sim
 * Resilient Direct WebRTC Peer-to-Peer (PeerJS with STUN + Public TURN Relays) & WebSocket Fallback
 * Features:
 * - Multi-STUN + Public TURN ICE traversal (4G/5G, symmetric NATs, cross-network)
 * - Heartbeat PING/PONG latency measurement & connection quality tracking
 * - Automatic reconnection with exponential backoff & pending message queue
 * - Idempotent room joins & message deduplication (eliminates double WebRTC+WS events)
 * - Dual-path sync (reliable for commands/lobby, fast throttled for real-time positions)
 */

import Peer, { DataConnection } from 'peerjs';
import { QueenType } from './types';

export type GameMode = 'waves' | 'pvp' | 'ctf';
export type ConnectionQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';
export type TransportType = 'webrtc' | 'websocket' | 'reconnecting' | 'connecting' | 'disconnected';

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
}

export interface NetworkStats {
  transport: TransportType;
  latencyMs: number | null;
  quality: ConnectionQuality;
  peerCount: number;
  reconnectAttempt: number;
  usingTurn: boolean;
}

type EventListener = (data: any) => void;

// Expanded worldwide ICE pool: STUN (Google, Cloudflare, Mozilla, Twilio) + Public TURN relays for strict NAT/4G/5G
export const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.services.mozilla.com' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.relay.metered.ca:80' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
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

const MAX_RECONNECT_ATTEMPTS = 5;
const HEARTBEAT_INTERVAL_MS = 2500;
const HEARTBEAT_TIMEOUT_MS = 10000;

export function formatP2PPeerId(roomCode: string): string {
  const sanitized = roomCode.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `ant-colony-p2p-${sanitized}`;
}

function generateRandomCode(): string {
  const num = Math.floor(10 + Math.random() * 90);
  const words = ['FOURMI', 'REINE', 'ESSAIM', 'TERRIER', 'COLONIE', 'LARVE', 'MYRMECO'];
  const prefix = words[Math.floor(Math.random() * words.length)];
  return `${prefix}-${num}`;
}

export function classifyConnectionQuality(latencyMs: number | null, connected: boolean): ConnectionQuality {
  if (!connected) return 'offline';
  if (latencyMs === null) return 'good';
  if (latencyMs <= 55) return 'excellent';
  if (latencyMs <= 120) return 'good';
  if (latencyMs <= 220) return 'fair';
  return 'poor';
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private peer: Peer | null = null;

  // Host role: reliable & fast connections to remote guests (keyed by playerId)
  private hostConnections: Map<string, DataConnection> = new Map();
  private hostPeerLastSeen: Map<string, number> = new Map();
  // Guest role: connection to host
  private guestHostConn: DataConnection | null = null;
  private lastPongAt: number = 0;

  private listeners: Map<string, Set<EventListener>> = new Map();
  private seenMessageIds: Set<string> = new Set();
  private pendingMessages: Array<{ type: string; payload: any; msgId: string }> = [];

  public myPlayerId: string | null = null;
  public currentRoom: RoomData | null = null;
  public availableRooms: RoomSummary[] = [];
  public isConnected: boolean = false;
  public p2pConnected: boolean = false;
  public transportType: TransportType = 'disconnected';
  public isHostRole: boolean = false;
  public latencyMs: number | null = null;
  public usingTurn: boolean = false;
  public reconnectAttempt: number = 0;

  private reconnectToken: string;
  private lastJoinInfo: { roomCode: string; pseudo: string } | null = null;
  private wsReconnectTimer: any = null;
  private p2pReconnectTimer: any = null;
  private wsFallbackTimer: any = null;
  private roomRefreshInterval: any = null;
  private heartbeatInterval: any = null;

  constructor() {
    this.reconnectToken = `tok_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    if (typeof window !== 'undefined') {
      this.initWebSocket();
      this.startRoomPolling();
      this.startHeartbeat();
    }
  }

  public getNetworkStats(): NetworkStats {
    const activeConnected = this.p2pConnected || this.isConnected;
    return {
      transport: this.transportType,
      latencyMs: this.latencyMs,
      quality: classifyConnectionQuality(this.latencyMs, activeConnected),
      peerCount: this.isHostRole ? this.hostConnections.size : this.p2pConnected ? 1 : 0,
      reconnectAttempt: this.reconnectAttempt,
      usingTurn: this.usingTurn,
    };
  }

  private emitNetworkStats() {
    this.emit('network_stats', this.getNetworkStats());
  }

  private createMsgId(): string {
    return `${this.myPlayerId || 'local'}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  }

  /**
   * Deduplicates messages received across WebRTC and WebSocket transports
   */
  public markMessageSeen(msgId?: string): boolean {
    if (!msgId) return false;
    if (this.seenMessageIds.has(msgId)) return true;
    this.seenMessageIds.add(msgId);
    if (this.seenMessageIds.size > 400) {
      const first = this.seenMessageIds.values().next().value;
      if (first) this.seenMessageIds.delete(first);
    }
    return false;
  }

  // ========================================================
  // 1. WEBSOCKET FALLBACK CONNECTION & ROOM DIRECTORY
  // ========================================================
  private initWebSocket() {
    if (typeof window === 'undefined') return;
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
        if (!this.p2pConnected && this.transportType !== 'reconnecting') {
          this.transportType = 'websocket';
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
          // Skip WS duplicate when active WebRTC P2P is already handling this room
          if (this.p2pConnected && data.type !== 'ERROR') {
            if (data.msgId && this.markMessageSeen(data.msgId)) return;
            // Avoid clobbering P2P room state or player ID from WS relay echo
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
        if (!this.p2pConnected) {
          this.transportType = 'disconnected';
        }
        this.emit('connection_changed', this.p2pConnected);
        this.emitNetworkStats();
        if (!this.wsReconnectTimer) {
          this.wsReconnectTimer = setTimeout(() => {
            this.wsReconnectTimer = null;
            this.initWebSocket();
          }, 3500);
        }
      };

      this.ws.onerror = () => {
        this.isConnected = false;
      };
    } catch (e) {
      console.warn('WebSocket connection attempt failed (relying on WebRTC P2P):', e);
    }
  }

  private startRoomPolling() {
    this.fetchRoomsHttp();
    if (!this.roomRefreshInterval) {
      this.roomRefreshInterval = setInterval(() => {
        this.fetchRoomsHttp();
      }, 5000);
    }
  }

  private async fetchRoomsHttp() {
    if (typeof window === 'undefined') return;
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
  // 2. HEARTBEAT (PING/PONG) & CONNECTION HEALTH MONITOR
  // ========================================================
  private startHeartbeat() {
    if (this.heartbeatInterval) return;
    this.heartbeatInterval = setInterval(() => {
      const now = Date.now();

      if (this.isHostRole) {
        // Host pings connected guests & prunes dead peers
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
        // Keep PeerJS signaling socket alive for new late joiners
        if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
          try { this.peer.reconnect(); } catch {}
        }
        this.emitNetworkStats();
      } else if (this.guestHostConn && this.guestHostConn.open) {
        if (this.lastPongAt > 0 && now - this.lastPongAt > HEARTBEAT_TIMEOUT_MS) {
          // Stale connection detected -> schedule clean reconnect
          this.scheduleGuestReconnect();
          return;
        }
        try {
          this.guestHostConn.send({ type: 'PING', payload: { ts: now } });
        } catch {}
      }
    }, HEARTBEAT_INTERVAL_MS);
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
  // 3. WEBRTC DIRECT PEER-TO-PEER (STUN + TURN + AUTO-RECONNECT)
  // ========================================================

  /**
   * HOST: Creates a globally-accessible WebRTC room (STUN + TURN)
   */
  public async createRoom(
    pseudo: string,
    roomName?: string,
    mode: GameMode = 'waves',
    waveLimit = 10,
    flagScoreLimit = 3
  ) {
    const rawCode = generateRandomCode();
    const roomId = rawCode;
    const peerId = formatP2PPeerId(roomId);
    const playerId = `p_host_${Date.now()}`;
    this.myPlayerId = playerId;
    this.isHostRole = true;
    this.reconnectAttempt = 0;
    this.usingTurn = false;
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
      pseudo: pseudo.trim() || 'Hôte Fourmi',
      team: 'red',
      color: TEAM_COLORS.red,
      isHost: true,
      isReady: true,
      queenType: 'standard',
      pingMs: 0,
      reconnectToken: this.reconnectToken,
    };

    this.currentRoom = {
      id: roomId,
      name: roomName || `Partie de ${pseudo}`,
      hostId: playerId,
      config,
      status: 'lobby',
      players: [hostPlayer],
      chat: [
        {
          id: `msg_sys_${Date.now()}`,
          sender: 'Système P2P',
          text: `Salon créé ! Code mondial : ${roomId}. Connexion WebRTC directe (STUN + relais TURN anti-NAT) prête pour vos amis.`,
          time: Date.now(),
          system: true,
        },
      ],
      createdAt: Date.now(),
      ctfState: mode === 'ctf' ? {
        flagCarrierId: null,
        flagCarrierTeam: null,
        flagPos: { x: 1200, y: 960 },
        scores: { red: 0, blue: 0, green: 0, purple: 0 },
      } : undefined,
    };

    // 1. Register room in HTTP directory (best-effort)
    if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
      fetch('/api/rooms/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: roomId,
          name: this.currentRoom?.name,
          hostName: pseudo,
          mode,
          waveLimit,
          flagScoreLimit,
        }),
      }).catch(() => {});
    }

    // 2. Register on WebSocket relay for fallback discovery
    this.sendWs('CREATE_ROOM', { roomId, playerId, pseudo, roomName, mode, waveLimit, flagScoreLimit });

    // 3. Setup WebRTC Host Peer with STUN + TURN + auto-reconnect
    this.cleanupPeer();

    if (typeof window !== 'undefined') {
      try {
        this.transportType = 'connecting';
        this.peer = new Peer(peerId, {
          config: {
            iceServers: PEER_ICE_SERVERS,
            iceCandidatePoolSize: 10,
          },
          debug: 1,
        });

        this.peer.on('open', (id) => {
          console.log(`[P2P WebRTC] Host Room Peer opened: ${id}`);
          this.p2pConnected = true;
          this.transportType = 'webrtc';
          this.reconnectAttempt = 0;
          this.emit('connection_changed', true);
          this.emitNetworkStats();
        });

        this.peer.on('connection', (conn) => {
          console.log(`[P2P WebRTC] Remote guest connecting: ${conn.peer}`);
          this.setupHostConnection(conn);
        });

        this.peer.on('disconnected', () => {
          console.warn('[P2P WebRTC] Host signaling disconnected, reconnecting...');
          if (this.peer && !this.peer.destroyed) {
            setTimeout(() => {
              try { this.peer?.reconnect(); } catch {}
            }, 1500);
          }
        });

        this.peer.on('error', (err: any) => {
          console.warn('[P2P WebRTC Host Error]:', err);
          if (err?.type === 'network' || err?.type === 'server-error' || err?.type === 'socket-error') {
            setTimeout(() => {
              try {
                if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
                  this.peer.reconnect();
                }
              } catch {}
            }, 2500);
          }
        });
      } catch (e) {
        console.error('[P2P WebRTC] Failed to initialize Host peer:', e);
      }
    }

    this.emit('room_joined', { room: this.currentRoom, playerId });
    this.emitNetworkStats();
  }

  /**
   * Setup incoming WebRTC DataConnection on the Host
   */
  private setupHostConnection(conn: DataConnection) {
    this.hostConnections.set(conn.peer, conn);
    this.hostPeerLastSeen.set(conn.peer, Date.now());

    conn.on('open', () => {
      console.log(`[P2P WebRTC] DataChannel open with guest: ${conn.peer}`);
      this.p2pConnected = true;
      this.transportType = 'webrtc';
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
      console.log(`[P2P WebRTC] Remote guest left: ${conn.peer}`);
      this.hostConnections.delete(conn.peer);
      this.hostPeerLastSeen.delete(conn.peer);
      if (this.currentRoom) {
        const leaving = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (leaving) {
          this.currentRoom.players = this.currentRoom.players.filter((p) => p.id !== conn.peer);
          this.currentRoom.chat.push({
            id: `msg_sys_${Date.now()}`,
            sender: 'Système P2P',
            text: `${leaving.pseudo} s'est déconnecté.`,
            time: Date.now(),
            system: true,
          });
          this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
          this.emit('room_updated', this.currentRoom);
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

        // Idempotent check: reuse existing slot if player reconnected with same ID or reconnectToken!
        const existing = this.currentRoom.players.find(
          (p) => p.id === guestId || (incomingToken && p.reconnectToken === incomingToken)
        );

        if (existing) {
          // Migrate player ID to the new peer ID cleanly
          const oldId = existing.id;
          if (oldId !== guestId && this.hostConnections.has(oldId)) {
            this.hostConnections.delete(oldId);
          }
          existing.id = guestId;
          if (payload?.pseudo) {
            existing.pseudo = String(payload.pseudo).trim().substring(0, 16) || existing.pseudo;
          }
          conn.send({
            type: 'ROOM_JOINED',
            payload: { room: this.currentRoom, playerId: guestId },
            msgId: this.createMsgId(),
          });
          this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
          this.emit('room_updated', this.currentRoom);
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
          queenType: 'standard',
          reconnectToken: incomingToken,
        };

        this.currentRoom.players.push(newPlayer);
        this.currentRoom.chat.push({
          id: `msg_sys_${Date.now()}`,
          sender: 'Système P2P',
          text: `${newPlayer.pseudo} a rejoint la partie en P2P direct !`,
          time: Date.now(),
          system: true,
        });

        conn.send({
          type: 'ROOM_JOINED',
          payload: { room: this.currentRoom, playerId: guestId },
          msgId: this.createMsgId(),
        });

        this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
        this.emit('room_updated', this.currentRoom);
        break;
      }

      case 'SET_READY': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player) {
          player.isReady = typeof payload?.isReady === 'boolean' ? payload.isReady : !player.isReady;
          this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SET_TEAM': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player && payload?.team && TEAM_COLORS[payload.team]) {
          player.team = payload.team;
          player.color = TEAM_COLORS[payload.team];
          this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
          this.emit('room_updated', this.currentRoom);
        }
        break;
      }

      case 'SET_QUEEN': {
        const player = this.currentRoom.players.find((p) => p.id === conn.peer);
        if (player && (payload?.queenType === 'standard' || payload?.queenType === 'fire')) {
          player.queenType = payload.queenType;
          this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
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

      case 'CTF_EVENT': {
        if (this.currentRoom.ctfState && payload?.action === 'score') {
          this.currentRoom.ctfState.scores[payload.team] = (this.currentRoom.ctfState.scores[payload.team] || 0) + 1;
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
   * CLIENT: Joins a room by room code with STUN+TURN WebRTC first, graceful WS fallback only if needed
   */
  public async joinRoom(roomCode: string, pseudo: string, isAutoReconnect: boolean = false) {
    const cleanCode = roomCode.trim().toUpperCase();
    if (!cleanCode) return;

    const targetPeerId = formatP2PPeerId(cleanCode);
    const guestPeerId = `ant-guest-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    this.myPlayerId = guestPeerId;
    this.isHostRole = false;
    this.lastJoinInfo = { roomCode: cleanCode, pseudo };
    if (!isAutoReconnect) {
      this.reconnectAttempt = 0;
      this.usingTurn = false;
      this.latencyMs = null;
    }

    this.transportType = isAutoReconnect ? 'reconnecting' : 'connecting';
    this.emitNetworkStats();

    if (this.wsFallbackTimer) {
      clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }

    this.cleanupPeer();

    if (typeof window !== 'undefined') {
      try {
        this.peer = new Peer(guestPeerId, {
          config: {
            iceServers: PEER_ICE_SERVERS,
            iceCandidatePoolSize: 10,
          },
          debug: 1,
        });

        // Graceful WS relay fallback if WebRTC takes > 4.5s (e.g. corporate firewall)
        this.wsFallbackTimer = setTimeout(() => {
          if (!this.p2pConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
            console.log('[P2P WebRTC] Slow handshake (>4.5s), trying WebSocket relay fallback...');
            this.sendWs('JOIN_ROOM', { roomId: cleanCode, pseudo });
          }
        }, 4500);

        this.peer.on('open', () => {
          if (!this.peer) return;
          const conn = this.peer.connect(targetPeerId, {
            reliable: true,
            serialization: 'json',
          });
          this.guestHostConn = conn;

          conn.on('open', () => {
            if (this.wsFallbackTimer) {
              clearTimeout(this.wsFallbackTimer);
              this.wsFallbackTimer = null;
            }
            this.p2pConnected = true;
            this.transportType = 'webrtc';
            this.reconnectAttempt = 0;
            this.lastPongAt = Date.now();
            this.inspectIceCandidateType(conn);
            this.emit('connection_changed', true);
            this.emitNetworkStats();

            conn.send({
              type: 'JOIN_REQUEST',
              payload: { pseudo, reconnectToken: this.reconnectToken },
              msgId: this.createMsgId(),
            });
            this.flushPendingMessages();
          });

          conn.on('data', (data: any) => {
            if (!data || typeof data !== 'object') return;
            this.lastPongAt = Date.now();

            if (data.type === 'PING') {
              try { conn.send({ type: 'PONG', payload: { ts: data.payload?.ts } }); } catch {}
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
            this.p2pConnected = false;
            this.latencyMs = null;
            this.emit('connection_changed', this.isConnected);
            if (this.lastJoinInfo && this.currentRoom) {
              this.scheduleGuestReconnect();
            } else {
              this.transportType = this.isConnected ? 'websocket' : 'disconnected';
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
            if (this.wsFallbackTimer) {
              clearTimeout(this.wsFallbackTimer);
              this.wsFallbackTimer = null;
            }
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.sendWs('JOIN_ROOM', { roomId: cleanCode, pseudo });
            } else if (!isAutoReconnect) {
              this.transportType = 'disconnected';
              this.emitNetworkStats();
              this.emit('error', `Salon "${cleanCode}" introuvable. Vérifiez le code ou que l'hôte a bien ouvert la partie.`);
            } else {
              this.scheduleGuestReconnect();
            }
          } else if (err?.type === 'network' || err?.type === 'server-error') {
            this.scheduleGuestReconnect();
          }
        });
      } catch (e) {
        console.error('[P2P WebRTC] Failed to initialize Guest peer:', e);
      }
    }
  }

  private scheduleGuestReconnect() {
    if (!this.lastJoinInfo || this.isHostRole) return;
    if (this.p2pReconnectTimer) return;
    if (this.reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      this.transportType = this.isConnected ? 'websocket' : 'disconnected';
      this.emitNetworkStats();
      this.emit('error', 'Connexion P2P interrompue. Cliquez sur « Reconnecter » pour réessayer.');
      return;
    }

    this.reconnectAttempt++;
    this.transportType = 'reconnecting';
    this.emitNetworkStats();

    const backoffMs = Math.min(8000, 1200 * Math.pow(1.6, this.reconnectAttempt - 1));
    this.p2pReconnectTimer = setTimeout(() => {
      this.p2pReconnectTimer = null;
      if (this.lastJoinInfo && !this.p2pConnected) {
        this.joinRoom(this.lastJoinInfo.roomCode, this.lastJoinInfo.pseudo, true);
      }
    }, backoffMs);
  }

  /**
   * Manual reconnect trigger from Lobby UI
   */
  public reconnectNow() {
    this.reconnectAttempt = 0;
    if (this.p2pReconnectTimer) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
    if (this.isHostRole) {
      if (this.peer && this.peer.disconnected && !this.peer.destroyed) {
        try { this.peer.reconnect(); } catch {}
      }
      if (!this.isConnected) this.initWebSocket();
      this.emitNetworkStats();
    } else if (this.lastJoinInfo) {
      this.joinRoom(this.lastJoinInfo.roomCode, this.lastJoinInfo.pseudo, true);
    } else {
      this.initWebSocket();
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

      case 'ROOM_JOINED':
        this.myPlayerId = payload.playerId || this.myPlayerId;
        this.currentRoom = payload.room;
        if (source === 'webrtc') {
          this.p2pConnected = true;
          this.transportType = 'webrtc';
        } else if (!this.p2pConnected) {
          this.transportType = 'websocket';
        }
        if (typeof window !== 'undefined' && payload?.room?.id) {
          try {
            const url = new URL(window.location.href);
            url.searchParams.set('room', payload.room.id);
            window.history.replaceState({}, '', url.toString());
          } catch {}
        }
        this.emit('room_joined', payload);
        this.emitNetworkStats();
        break;

      case 'ROOM_UPDATED':
        this.currentRoom = payload.room;
        this.emit('room_updated', payload.room);
        break;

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

      case 'CTF_EVENT':
        if (this.currentRoom && this.currentRoom.ctfState) {
          if (payload.action === 'score') {
            this.currentRoom.ctfState.scores[payload.team] = (this.currentRoom.ctfState.scores[payload.team] || 0) + 1;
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
  // 4. IN-LOBBY & IN-GAME ACTION SENDERS (NO DOUBLE-SEND)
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
    if (bufferIfOffline && this.pendingMessages.length < 40) {
      this.pendingMessages.push({ type, payload, msgId });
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
    if (!this.p2pConnected || this.isHostRole) {
      this.sendWs('UPDATE_CONFIG', config);
    }
  }

  public toggleReady() {
    if (this.isHostRole && this.currentRoom) {
      const me = this.currentRoom.players.find((p) => p.id === this.myPlayerId);
      if (me) {
        me.isReady = !me.isReady;
        this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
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
        this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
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
        this.broadcastP2P({ type: 'ROOM_UPDATED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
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

  public startGame() {
    if (this.isHostRole && this.currentRoom) {
      this.currentRoom.status = 'playing';
      this.broadcastP2P({ type: 'GAME_STARTED', payload: { room: this.currentRoom }, msgId: this.createMsgId() });
      this.emit('game_started', this.currentRoom);
    }
    this.sendWs('START_GAME', {});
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
      // Do not buffer transient position snapshots when offline
      this.sendGuestOrFallback('PEER_SYNC', payload, false);
    }
  }

  public sendCtfEvent(event: any) {
    if (this.isHostRole) {
      if (this.currentRoom?.ctfState && event.action === 'score') {
        this.currentRoom.ctfState.scores[event.team] = (this.currentRoom.ctfState.scores[event.team] || 0) + 1;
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

  public leaveRoom() {
    this.lastJoinInfo = null;
    this.reconnectAttempt = 0;
    this.pendingMessages = [];
    if (this.p2pReconnectTimer) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
    if (this.wsFallbackTimer) {
      clearTimeout(this.wsFallbackTimer);
      this.wsFallbackTimer = null;
    }
    this.cleanupPeer();
    this.sendWs('LEAVE_ROOM', {});
    this.currentRoom = null;
    this.myPlayerId = null;
    this.isHostRole = false;
    this.p2pConnected = false;
    this.latencyMs = null;
    this.usingTurn = false;
    this.transportType = this.isConnected ? 'websocket' : 'disconnected';
    if (typeof window !== 'undefined' && window.location.search) {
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
