import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MultiplayerClient,
  PEER_ICE_SERVERS,
  classifyConnectionQuality,
  generateShortRoomCode,
  normalizeRoomCode,
  validateMultiplayerStart,
} from './multiplayer';

describe('MultiplayerClient Hardened P2P & Launch Rules', () => {
  it('generateShortRoomCode produces unambiguous 5-char codes and normalizeRoomCode handles URLs & codes', () => {
    for (let i = 0; i < 30; i++) {
      const code = generateShortRoomCode();
      assert.equal(code.length, 5);
      assert.doesNotMatch(code, /[0O1IL]/, 'Short code must exclude ambiguous 0/O/1/I/L characters');
    }
    assert.equal(normalizeRoomCode('  k7m9x  '), 'K7M9X');
    assert.equal(normalizeRoomCode('https://antcolony.example/?room=k7m9x&foo=1'), 'K7M9X');
    assert.equal(normalizeRoomCode('https://antcolony.example/?join=FOURMI-42'), 'FOURMI-42');
  });

  it('createRoom initializes host player with default queenType "standard"', async () => {
    const client = new MultiplayerClient();
    await client.createRoom('TestHost', 'TestRoom', 'pvp');

    assert.ok(client.currentRoom);
    assert.equal(client.currentRoom.players.length, 1);
    assert.equal(client.currentRoom.id.length, 5);
    const host = client.currentRoom.players[0];
    assert.equal(host.id, client.myPlayerId);
    assert.equal(host.queenType, 'standard');
    assert.equal(host.pseudo, 'TestHost');
  });

  it('forbids launching multiplayer solo (< 2 players), requires guests ready, and requires >= 2 teams in PvP/CTF', async () => {
    const host = new MultiplayerClient();
    await host.createRoom('SoloHost', 'Arena', 'pvp');

    let lastError = '';
    host.on('error', (msg) => {
      lastError = msg;
    });

    // 1. Solo launch must be rejected
    assert.equal(validateMultiplayerStart(host.currentRoom).canStart, false);
    assert.equal(host.startGame(), false);
    assert.match(lastError, /2 joueurs/i);

    // 2. Second player joins (not ready yet) -> still blocked
    const mockConn = { peer: 'guest-p2', send: () => {} };
    host.handleHostReceivedData(mockConn, 'JOIN_REQUEST', {
      pseudo: 'Rival',
      reconnectToken: 'tok-p2',
    });
    assert.equal(host.currentRoom?.players.length, 2);
    assert.equal(validateMultiplayerStart(host.currentRoom).canStart, false);

    // 3. Second player readies up, but switches to same team 'red' in PvP -> blocked
    host.handleHostReceivedData(mockConn, 'SET_READY', { isReady: true });
    host.handleHostReceivedData(mockConn, 'SET_TEAM', { team: 'red' });
    assert.equal(validateMultiplayerStart(host.currentRoom).canStart, false);

    // 4. Second player switches to 'blue' and host picks Fire Queen -> start succeeds!
    host.handleHostReceivedData(mockConn, 'SET_TEAM', { team: 'blue' });
    host.setQueenType('fire');
    host.handleHostReceivedData(mockConn, 'SET_QUEEN', { queenType: 'fire' });

    let startedRoom: any = null;
    host.on('game_started', (room) => {
      startedRoom = room;
    });

    assert.equal(host.startGame(), true);
    assert.ok(startedRoom);
    assert.equal(startedRoom.players[0].queenType, 'fire');
    assert.equal(startedRoom.players[1].queenType, 'fire');
  });

  it('setQueenType and updatePseudo update host state and emit room_updated', async () => {
    const client = new MultiplayerClient();
    await client.createRoom('TestHost', 'TestRoom', 'waves');

    let latestRoom: any = null;
    client.on('room_updated', (room) => {
      latestRoom = room;
    });

    client.setQueenType('fire');
    assert.equal(latestRoom.players[0].queenType, 'fire');

    client.updatePseudo('RoiFourmi');
    assert.equal(latestRoom.players[0].pseudo, 'RoiFourmi');
  });

  it('includes redundant STUN and UDP/TCP/TLS TURN ICE servers for NAT/4G traversal', () => {
    const allUrls = PEER_ICE_SERVERS.flatMap((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]));
    assert.ok(allUrls.filter((u) => u.startsWith('stun:')).length >= 5);
    assert.ok(allUrls.some((u) => u.startsWith('turn:')));
    assert.ok(allUrls.some((u) => u.includes('transport=tcp')));
    assert.ok(allUrls.some((u) => u.startsWith('turns:')));
  });

  it('idempotently reuses player slot and emits peer_reconnected when guest reconnects mid-match', async () => {
    const host = new MultiplayerClient();
    await host.createRoom('HostAnt', 'Colonie', 'waves');

    const sent: any[] = [];
    const mockConn1 = { peer: 'guest-peer-1', send: (d: any) => { sent.push(d); } };
    host.handleHostReceivedData(mockConn1, 'JOIN_REQUEST', {
      pseudo: 'Ami4G',
      reconnectToken: 'tok-stable-123',
    });
    host.handleHostReceivedData(mockConn1, 'SET_READY', { isReady: true });
    assert.equal(host.startGame(), true);

    let reconnectedPeerId: string | null = null;
    host.on('peer_reconnected', (info) => {
      reconnectedPeerId = info.playerId;
    });

    // Guest drops & reconnects mid-match with new peer ID but same reconnectToken
    const mockConn2 = { peer: 'guest-peer-2', send: (d: any) => { sent.push(d); } };
    host.handleHostReceivedData(mockConn2, 'JOIN_REQUEST', {
      pseudo: 'Ami4G',
      reconnectToken: 'tok-stable-123',
    });
    assert.equal(host.currentRoom?.players.length, 2, 'Reconnect must NOT duplicate player in room');
    assert.equal(host.currentRoom?.players[1].id, 'guest-peer-2', 'Player slot migrates cleanly to new peer ID');
    assert.equal(reconnectedPeerId, 'guest-peer-2', 'Mid-match reconnect must trigger host state snapshot resync');
  });

  it('deduplicates messages via markMessageSeen and grades latency quality accurately', () => {
    const client = new MultiplayerClient();
    assert.equal(client.markMessageSeen('msg-1'), false);
    assert.equal(client.markMessageSeen('msg-1'), true);
    assert.equal(client.markMessageSeen('msg-2'), false);

    assert.equal(classifyConnectionQuality(25, true), 'excellent');
    assert.equal(classifyConnectionQuality(95, true), 'good');
    assert.equal(classifyConnectionQuality(180, true), 'fair');
    assert.equal(classifyConnectionQuality(320, true), 'poor');
    assert.equal(classifyConnectionQuality(20, false), 'offline');
  });
});
