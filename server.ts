import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import fs from 'fs';

const PORT = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

// Types for Multiplayer Lobby & Game Modes
export type GameMode = 'waves' | 'pvp' | 'ctf';

export interface RoomConfig {
  mode: GameMode;
  waveLimit: number; // 10, 20, or 999 (Infini)
  flagScoreLimit: number; // For CTF (e.g. 3 captures)
  mapSeed: number;
  initialFood: number;
}

export type QueenType = 'standard' | 'fire';

export interface LobbyPlayer {
  id: string;
  pseudo: string;
  team: 'red' | 'blue' | 'green' | 'purple';
  color: string;
  isHost: boolean;
  isReady: boolean;
  queenType?: QueenType;
}

export interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  time: number;
  system?: boolean;
}

export interface Room {
  id: string;
  name: string;
  hostId: string;
  config: RoomConfig;
  status: 'lobby' | 'playing' | 'ended';
  players: Map<string, LobbyPlayer>;
  chat: ChatMessage[];
  createdAt: number;
  // CTF state if applicable
  ctfState?: {
    flagCarrierId: string | null;
    flagCarrierTeam: string | null;
    flagPos: { x: number; y: number };
    scores: Record<string, number>;
  };
}

const app = express();
app.use(express.json());

// Enable permissive CORS on /api endpoints only
app.use('/api', (req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// In-memory active game rooms + shared cache
const rooms = new Map<string, Room>();
const clientRooms = new Map<WebSocket, { roomId: string; playerId: string }>();

// Persistent room cache file path in /tmp (shared within container filesystem)
const ROOMS_CACHE_FILE = path.join('/tmp', 'ant_rooms_cache.json');

function saveRoomsCache() {
  try {
    const list = Array.from(rooms.values()).map((r) => ({
      ...r,
      players: Array.from(r.players.values()),
    }));
    fs.writeFileSync(ROOMS_CACHE_FILE, JSON.stringify(list));
  } catch (e) {
    // ignore
  }
}

function loadRoomsCache() {
  try {
    if (fs.existsSync(ROOMS_CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(ROOMS_CACHE_FILE, 'utf-8'));
      if (Array.isArray(data)) {
        for (const item of data) {
          if (item && item.id && !rooms.has(item.id)) {
            const playerMap = new Map<string, LobbyPlayer>();
            if (Array.isArray(item.players)) {
              for (const p of item.players) {
                playerMap.set(p.id, p);
              }
            }
            rooms.set(item.id, {
              ...item,
              players: playerMap,
            });
          }
        }
      }
    }
  } catch (e) {
    // ignore
  }
}
loadRoomsCache();

// Generate friendly Room Code e.g. "FOURMI-42"
function generateRoomCode(): string {
  const num = Math.floor(10 + Math.random() * 90);
  const words = ['FOURMI', 'REINE', 'ESSAIM', 'TERRIER', 'COLONIE', 'LARVE', 'MYRMECO'];
  const prefix = words[Math.floor(Math.random() * words.length)];
  return `${prefix}-${num}`;
}

const TEAM_COLORS: Record<string, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#10b981',
  purple: '#a855f7',
};

// Broadcast to all clients in a specific room
function broadcastToRoom(roomId: string, message: object, excludeWs?: WebSocket) {
  const payload = JSON.stringify(message);
  for (const [ws, info] of clientRooms.entries()) {
    if (info.roomId === roomId && ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

// Helper to serialize public lobbies
function getPublicRoomList() {
  loadRoomsCache();
  return Array.from(rooms.values())
    .filter((r) => r.status === 'lobby')
    .map((r) => ({
      id: r.id,
      name: r.name,
      hostName: Array.from(r.players.values()).find((p) => p.isHost)?.pseudo || 'Inconnu',
      playerCount: r.players.size,
      maxPlayers: 4,
      mode: r.config.mode,
      status: r.status,
    }));
}

// REST Endpoints
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    roomsCount: rooms.size,
    clientsCount: clientRooms.size,
    timestamp: Date.now(),
  });
});

app.get('/api/rooms', (_req, res) => {
  res.json(getPublicRoomList());
});

// Single room lookup for direct joiners
app.get('/api/rooms/:id', (req, res) => {
  loadRoomsCache();
  const room = rooms.get(req.params.id.toUpperCase());
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json({
    id: room.id,
    name: room.name,
    config: room.config,
    playerCount: room.players.size,
    status: room.status,
    players: Array.from(room.players.values()),
  });
});

// Register P2P room from client
app.post('/api/rooms/register', (req, res) => {
  const { id, name, hostName, mode, waveLimit, flagScoreLimit } = req.body;
  if (!id) return res.status(400).json({ error: 'Missing room id' });
  
  const roomId = id.toUpperCase();
  if (!rooms.has(roomId)) {
    const defaultMode: GameMode = mode || 'waves';
    const playerMap = new Map<string, LobbyPlayer>();
    playerMap.set('host', {
      id: 'host',
      pseudo: hostName || 'Hôte P2P',
      team: 'red',
      color: TEAM_COLORS.red,
      isHost: true,
      isReady: true,
      queenType: 'standard',
    });
    rooms.set(roomId, {
      id: roomId,
      name: name || `Partie de ${hostName || 'Hôte'}`,
      hostId: 'host',
      config: {
        mode: defaultMode,
        waveLimit: waveLimit || 10,
        flagScoreLimit: flagScoreLimit || 3,
        mapSeed: 42,
        initialFood: 250,
      },
      status: 'lobby',
      players: playerMap,
      chat: [],
      createdAt: Date.now(),
    });
    saveRoomsCache();
    broadcastRoomList();
  }
  res.json({ success: true, room: rooms.get(roomId) });
});

// Setup HTTP & WebSocket Server
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

function broadcastRoomList() {
  const payload = JSON.stringify({ type: 'ROOMS_LIST', payload: getPublicRoomList() });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  let currentPlayerId: string | null = null;
  let currentRoomId: string | null = null;

  // Immediately send room list to newly connected client
  ws.send(JSON.stringify({ type: 'ROOMS_LIST', payload: getPublicRoomList() }));

  ws.on('message', (raw) => {
    try {
      const data = JSON.parse(raw.toString());
      const { type, payload } = data;

      switch (type) {
        case 'GET_ROOMS': {
          ws.send(JSON.stringify({ type: 'ROOMS_LIST', payload: getPublicRoomList() }));
          break;
        }

        case 'CREATE_ROOM': {
          const pseudo = (payload.pseudo || 'Reine Rouge').trim().substring(0, 16);
          // Honor client requested roomId if provided to keep WebRTC Peer ID & Server room synced
          const roomId = (payload.roomId || generateRoomCode()).trim().toUpperCase();
          const playerId = payload.playerId || `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          currentPlayerId = playerId;
          currentRoomId = roomId;

          const defaultMode: GameMode = payload.mode || 'waves';
          const newRoom: Room = {
            id: roomId,
            name: payload.roomName || `Partie de ${pseudo}`,
            hostId: playerId,
            config: {
              mode: defaultMode,
              waveLimit: payload.waveLimit || 10,
              flagScoreLimit: payload.flagScoreLimit || 3,
              mapSeed: Math.floor(Math.random() * 1000000),
              initialFood: 250,
            },
            status: 'lobby',
            players: new Map(),
            chat: [
              {
                id: `msg_sys_${Date.now()}`,
                sender: 'Système',
                text: `Bienvenue dans le salon ${roomId} ! Configurez la partie et préparez-vous.`,
                time: Date.now(),
                system: true,
              },
            ],
            createdAt: Date.now(),
            ctfState: defaultMode === 'ctf' ? {
              flagCarrierId: null,
              flagCarrierTeam: null,
              flagPos: { x: 1200, y: 960 },
              scores: { red: 0, blue: 0, green: 0, purple: 0 },
            } : undefined,
          };

          const hostPlayer: LobbyPlayer = {
            id: playerId,
            pseudo,
            team: 'red',
            color: TEAM_COLORS.red,
            isHost: true,
            isReady: true,
            queenType: 'standard',
          };

          newRoom.players.set(playerId, hostPlayer);
          rooms.set(roomId, newRoom);
          clientRooms.set(ws, { roomId, playerId });
          saveRoomsCache();
          broadcastRoomList();

          ws.send(
            JSON.stringify({
              type: 'ROOM_JOINED',
              payload: {
                roomId,
                playerId,
                room: {
                  ...newRoom,
                  players: Array.from(newRoom.players.values()),
                },
              },
            })
          );
          break;
        }

        case 'JOIN_ROOM': {
          const targetRoomId = (payload.roomId || '').trim().toUpperCase();
          const pseudo = (payload.pseudo || 'Fourmi Exploratrice').trim().substring(0, 16);
          const room = rooms.get(targetRoomId);

          if (!room) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: `Salon "${targetRoomId}" introuvable.` } }));
            return;
          }

          if (room.status !== 'lobby') {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Cette partie a déjà commencé.' } }));
            return;
          }

          if (room.players.size >= 4) {
            ws.send(JSON.stringify({ type: 'ERROR', payload: { message: 'Le salon est complet (4/4 joueurs).' } }));
            return;
          }

          const playerId = `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          currentPlayerId = playerId;
          currentRoomId = targetRoomId;

          // Assign available team
          const existingTeams = new Set(Array.from(room.players.values()).map((p) => p.team));
          const teams: ('red' | 'blue' | 'green' | 'purple')[] = ['blue', 'green', 'purple', 'red'];
          const assignedTeam = teams.find((t) => !existingTeams.has(t)) || 'blue';

          const newPlayer: LobbyPlayer = {
            id: playerId,
            pseudo,
            team: assignedTeam,
            color: TEAM_COLORS[assignedTeam],
            isHost: false,
            isReady: false,
            queenType: 'standard',
          };

          room.players.set(playerId, newPlayer);
          clientRooms.set(ws, { roomId: targetRoomId, playerId });
          saveRoomsCache();
          broadcastRoomList();

          room.chat.push({
            id: `msg_sys_${Date.now()}`,
            sender: 'Système',
            text: `${pseudo} a rejoint la colonie (${assignedTeam.toUpperCase()}) !`,
            time: Date.now(),
            system: true,
          });

          // Confirm to joining client
          ws.send(
            JSON.stringify({
              type: 'ROOM_JOINED',
              payload: {
                roomId: targetRoomId,
                playerId,
                room: {
                  ...room,
                  players: Array.from(room.players.values()),
                },
              },
            })
          );

          // Broadcast updated room to all members
          broadcastToRoom(targetRoomId, {
            type: 'ROOM_UPDATED',
            payload: {
              room: {
                ...room,
                players: Array.from(room.players.values()),
              },
            },
          });
          break;
        }

        case 'UPDATE_CONFIG': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room || room.hostId !== currentPlayerId) return;

          if (payload.mode) room.config.mode = payload.mode;
          if (payload.waveLimit) room.config.waveLimit = payload.waveLimit;
          if (payload.flagScoreLimit) room.config.flagScoreLimit = payload.flagScoreLimit;

          room.chat.push({
            id: `msg_sys_${Date.now()}`,
            sender: 'Système',
            text: `Mode de jeu configuré : ${
              room.config.mode === 'waves'
                ? `Vagues d'attaques (${room.config.waveLimit === 999 ? 'Infini' : room.config.waveLimit + ' vagues'})`
                : room.config.mode === 'pvp'
                ? 'Match à Mort (PvP)'
                : `Capture de Drapeau (${room.config.flagScoreLimit} points)`
            }`,
            time: Date.now(),
            system: true,
          });

          broadcastToRoom(currentRoomId, {
            type: 'ROOM_UPDATED',
            payload: {
              room: {
                ...room,
                players: Array.from(room.players.values()),
              },
            },
          });
          break;
        }

        case 'SET_READY': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(currentPlayerId);
          if (!player) return;

          player.isReady = !player.isReady;
          broadcastToRoom(currentRoomId, {
            type: 'ROOM_UPDATED',
            payload: {
              room: {
                ...room,
                players: Array.from(room.players.values()),
              },
            },
          });
          break;
        }

        case 'SET_TEAM': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(currentPlayerId);
          if (!player) return;

          const team = payload.team as 'red' | 'blue' | 'green' | 'purple';
          if (['red', 'blue', 'green', 'purple'].includes(team)) {
            player.team = team;
            player.color = TEAM_COLORS[team];
            broadcastToRoom(currentRoomId, {
              type: 'ROOM_UPDATED',
              payload: {
                room: {
                  ...room,
                  players: Array.from(room.players.values()),
                },
              },
            });
          }
          break;
        }

        case 'SET_QUEEN': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(currentPlayerId);
          if (!player) return;

          const queenType = payload.queenType as QueenType;
          if (queenType === 'standard' || queenType === 'fire') {
            player.queenType = queenType;
            saveRoomsCache();
            broadcastToRoom(currentRoomId, {
              type: 'ROOM_UPDATED',
              payload: {
                room: {
                  ...room,
                  players: Array.from(room.players.values()),
                },
              },
            });
          }
          break;
        }

        case 'SEND_CHAT': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room) return;
          const player = room.players.get(currentPlayerId);
          if (!player) return;

          const text = (payload.text || '').trim().substring(0, 180);
          if (!text) return;

          const msg: ChatMessage = {
            id: `msg_${Date.now()}_${Math.random()}`,
            sender: player.pseudo,
            text,
            time: Date.now(),
          };

          room.chat.push(msg);
          if (room.chat.length > 80) room.chat.shift();

          broadcastToRoom(currentRoomId, {
            type: 'CHAT_MESSAGE',
            payload: msg,
          });
          break;
        }

        case 'START_GAME': {
          if (!currentRoomId || !currentPlayerId) return;
          const room = rooms.get(currentRoomId);
          if (!room || room.hostId !== currentPlayerId) return;

          const playerList = Array.from(room.players.values());
          if (playerList.length < 2) {
            ws.send(JSON.stringify({
              type: 'ERROR',
              payload: { message: 'Minimum 2 joueurs requis pour lancer en multijoueur.' },
            }));
            return;
          }
          if (room.config.mode === 'pvp' || room.config.mode === 'ctf') {
            const distinctTeams = new Set(playerList.map((p) => p.team));
            if (distinctTeams.size < 2) {
              ws.send(JSON.stringify({
                type: 'ERROR',
                payload: { message: 'Choisissez au moins 2 équipes différentes pour ce mode.' },
              }));
              return;
            }
          }

          room.status = 'playing';
          saveRoomsCache();
          broadcastRoomList();

          // Broadcast game launch to all players in this room
          broadcastToRoom(currentRoomId, {
            type: 'GAME_STARTED',
            payload: {
              room: {
                ...room,
                players: Array.from(room.players.values()),
              },
            },
          });
          break;
        }

        // Real-Time In-Game Peer Action Relay (Movement, Building, Attacks, Flag Capture)
        case 'PEER_ACTION': {
          if (!currentRoomId) return;
          broadcastToRoom(
            currentRoomId,
            {
              type: 'PEER_ACTION',
              payload: {
                senderId: currentPlayerId,
                ...payload,
              },
            },
            ws // Exclude sender
          );
          break;
        }

        // Real-Time Heartbeat Sync
        case 'PEER_SYNC': {
          if (!currentRoomId) return;
          broadcastToRoom(
            currentRoomId,
            {
              type: 'PEER_SYNC',
              payload: {
                senderId: currentPlayerId,
                ...payload,
              },
            },
            ws
          );
          break;
        }

        // CTF Event (Flag pickup, drop, score)
        case 'CTF_EVENT': {
          if (!currentRoomId) return;
          const room = rooms.get(currentRoomId);
          if (room && room.ctfState) {
            if (payload.action === 'pickup') {
              room.ctfState.flagCarrierId = payload.playerId;
              room.ctfState.flagCarrierTeam = payload.team;
            } else if (payload.action === 'drop') {
              room.ctfState.flagCarrierId = null;
              room.ctfState.flagCarrierTeam = null;
              room.ctfState.flagPos = payload.pos || { x: 1200, y: 960 };
            } else if (payload.action === 'score') {
              room.ctfState.flagCarrierId = null;
              room.ctfState.flagCarrierTeam = null;
              room.ctfState.flagPos = { x: 1200, y: 960 }; // reset to central open zone
              room.ctfState.scores[payload.team] = (room.ctfState.scores[payload.team] || 0) + 1;
            }
          }

          broadcastToRoom(currentRoomId, {
            type: 'CTF_EVENT',
            payload,
          });
          break;
        }

        case 'LEAVE_ROOM': {
          handleDisconnect();
          break;
        }
      }
    } catch (err) {
      console.error('WebSocket message parsing error:', err);
    }
  });

  const handleDisconnect = () => {
    if (currentRoomId && currentPlayerId) {
      const room = rooms.get(currentRoomId);
      if (room) {
        const leavingPlayer = room.players.get(currentPlayerId);
        room.players.delete(currentPlayerId);

        if (room.players.size === 0) {
          // Do not delete room! Keep room alive so players can reconnect or join back!
          saveRoomsCache();
          broadcastRoomList();
        } else {
          // Pass host to remaining player if host left
          if (room.hostId === currentPlayerId) {
            const nextHost = Array.from(room.players.values())[0];
            if (nextHost) {
              nextHost.isHost = true;
              nextHost.isReady = true;
              room.hostId = nextHost.id;
            }
          }

          room.chat.push({
            id: `msg_sys_${Date.now()}`,
            sender: 'Système',
            text: `${leavingPlayer?.pseudo || 'Un joueur'} s'est déconnecté.`,
            time: Date.now(),
            system: true,
          });

          broadcastToRoom(currentRoomId, {
            type: 'ROOM_UPDATED',
            payload: {
              room: {
                ...room,
                players: Array.from(room.players.values()),
              },
            },
          });
          saveRoomsCache();
          broadcastRoomList();
        }
      }
    }
    clientRooms.delete(ws);
    currentRoomId = null;
    currentPlayerId = null;
  };

  ws.on('close', handleDisconnect);
  ws.on('error', handleDisconnect);
});

function getLatestMtimeMs(targetPath: string): number {
  let latest = 0;
  try {
    const stat = fs.statSync(targetPath);
    if (stat.isFile()) return stat.mtimeMs;
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
        if (entry.name.endsWith('.test.ts') || entry.name === 'node_modules' || entry.name === 'dist') {
          continue;
        }
        const m = getLatestMtimeMs(path.join(targetPath, entry.name));
        if (m > latest) latest = m;
      }
    }
  } catch {
    // ignore missing paths
  }
  return latest;
}

// Mount Static Compiled Bundle (production or HMR-disabled preview) or Vite Dev Middleware
async function startServer() {
  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const wantsCompiledDist = isProd || process.env.DISABLE_HMR === 'true';

  if (wantsCompiledDist) {
    const distMtime = fs.existsSync(distIndex) ? fs.statSync(distIndex).mtimeMs : 0;
    const latestSrcMtime = Math.max(
      getLatestMtimeMs(path.resolve(process.cwd(), 'src')),
      getLatestMtimeMs(path.resolve(process.cwd(), 'index.html')),
      getLatestMtimeMs(path.resolve(process.cwd(), 'vite.config.ts'))
    );
    if (distMtime === 0 || latestSrcMtime > distMtime) {
      console.log('[Ant Colony Server] Rebuilding stale dist/ bundle before serving...');
      const { build } = await import('vite');
      await build({ logLevel: 'warn' });
    }
  }

  const serveCompiledDist = wantsCompiledDist && fs.existsSync(distIndex);

  if (serveCompiledDist) {
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Ant Colony Server] Running on http://0.0.0.0:${PORT} (${serveCompiledDist ? 'compiled-dist' : 'vite-dev'} mode)`
    );
  });
}

startServer().catch((err) => {
  console.error('[Ant Colony Server] Startup failed:', err);
  process.exit(1);
});
