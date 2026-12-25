import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MultiplayerClient, PEER_ICE_SERVERS, classifyConnectionQuality } from './multiplayer';

describe('MultiplayerClient Queen Selection & P2P Reliability', () => {
  it('createRoom initializes host player with default queenType "standard"', async () => {
    const client = new MultiplayerClient();
    await client.createRoom('TestHost', 'TestRoom', 'pvp');

    assert.ok(client.currentRoom);
    assert.equal(client.currentRoom.players.length, 1);
    const host = client.currentRoom.players[0];
    assert.equal(host.id, client.myPlayerId);
    assert.equal(host.queenType, 'standard');
  });

  it('setQueenType updates host player queenType and emits room_updated', async () => {
    const client = new MultiplayerClient();
    await client.createRoom('TestHost', 'TestRoom', 'waves');

    let updatedRoomPlayers: any[] = [];
    client.on('room_updated', (room) => {
      updatedRoomPlayers = room.players;
    });

    client.setQueenType('fire');

    assert.equal(client.currentRoom?.players[0].queenType, 'fire');
    assert.equal(updatedRoomPlayers.length, 1);
    assert.equal(updatedRoomPlayers[0].queenType, 'fire');

    client.setQueenType('standard');
    assert.equal(client.currentRoom?.players[0].queenType, 'standard');
  });

  it('startGame emits game_started preserving each player selected queenType', async () => {
    const client = new MultiplayerClient();
    await client.createRoom('FireCommander', 'Arena', 'pvp');
    client.setQueenType('fire');

    let startedQueenType: string | undefined;
    client.on('game_started', (room) => {
      const me = room.players.find((p: any) => p.id === client.myPlayerId);
      startedQueenType = me?.queenType;
    });

    client.startGame();
    assert.equal(startedQueenType, 'fire');
  });

  it('includes both STUN and TURN ICE servers for NAT/4G traversal', () => {
    const allUrls = PEER_ICE_SERVERS.flatMap((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]));
    assert.ok(allUrls.some((u) => u.startsWith('stun:')));
    assert.ok(allUrls.some((u) => u.startsWith('turn:')));
  });

  it('idempotently reuses player slot when guest reconnects with same reconnectToken', async () => {
    const host = new MultiplayerClient();
    await host.createRoom('HostAnt', 'Colonie', 'waves');

    const sent: any[] = [];
    const mockConn1 = { peer: 'guest-peer-1', send: (d: any) => { sent.push(d); } };
    host.handleHostReceivedData(mockConn1, 'JOIN_REQUEST', {
      pseudo: 'Ami4G',
      reconnectToken: 'tok-stable-123',
    });
    assert.equal(host.currentRoom?.players.length, 2);
    assert.equal(host.currentRoom?.players[1].id, 'guest-peer-1');

    // Guest drops & reconnects with new peer ID but same reconnectToken
    const mockConn2 = { peer: 'guest-peer-2', send: (d: any) => { sent.push(d); } };
    host.handleHostReceivedData(mockConn2, 'JOIN_REQUEST', {
      pseudo: 'Ami4G',
      reconnectToken: 'tok-stable-123',
    });
    assert.equal(host.currentRoom?.players.length, 2, 'Reconnect must NOT duplicate player in room');
    assert.equal(host.currentRoom?.players[1].id, 'guest-peer-2', 'Player slot migrates cleanly to new peer ID');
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
