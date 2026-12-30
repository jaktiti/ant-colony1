import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateFriendCode,
  normalizeFriendCode,
  isValidFriendCode,
  generateAccountId,
  normalizeAccountId,
  isValidAccountId,
  maskAccountId,
  deriveAccountCredentials,
  hashRoomPassword,
  verifyRoomPassword,
  sanitizeLobbyInput,
  isLobbyFresh,
  formatPresenceDisplay,
  buildFriendRequestId,
  buildRoomInviteId,
  mapFirebaseAuthError,
} from './socialUtils';

test('generateFriendCode and normalizeFriendCode strictly match blueprint regex', () => {
  const code = generateFriendCode(() => 0.25);
  assert.equal(isValidFriendCode(code), true);
  assert.match(code, /^ANT-[A-Z0-9]{6}$/);

  assert.equal(normalizeFriendCode('  k7m9x2 '), 'ANT-K7M9X2');
  assert.equal(normalizeFriendCode('ant-7k9p'), 'ANT-7K9P');
  assert.equal(isValidFriendCode(normalizeFriendCode('k7m9x2')), true);
  assert.equal(isValidFriendCode('INVALID'), false);
});

test('generateAccountId, normalizeAccountId, maskAccountId, and deriveAccountCredentials work deterministically', async () => {
  const id = generateAccountId((n) => Uint8Array.from({ length: n }, (_, i) => i * 7));
  assert.equal(isValidAccountId(id), true);
  assert.match(id, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  assert.equal(normalizeAccountId('a7k9 m2p4 x8b3 n5q6'), 'A7K9-M2P4-X8B3-N5Q6');
  assert.equal(normalizeAccountId('a7k9m2p4x8b3n5q6'), 'A7K9-M2P4-X8B3-N5Q6');
  assert.equal(isValidAccountId(normalizeAccountId('a7k9m2p4x8b3n5q6')), true);
  assert.equal(isValidAccountId('SHORT-ID'), false);
  assert.equal(maskAccountId(id), '••••-••••-••••-••••');

  const creds1 = await deriveAccountCredentials('a7k9m2p4x8b3n5q6');
  const creds2 = await deriveAccountCredentials('A7K9-M2P4-X8B3-N5Q6');
  const credsOther = await deriveAccountCredentials('B7K9-M2P4-X8B3-N5Q6');

  assert.equal(creds1.accountId, 'A7K9-M2P4-X8B3-N5Q6');
  assert.equal(creds1.email, creds2.email);
  assert.equal(creds1.password, creds2.password);
  assert.notEqual(creds1.email, credsOther.email);
  assert.notEqual(creds1.password, credsOther.password);
  assert.match(creds1.email, /^id-[a-f0-9]{24}@antcolony\.id$/);
  assert.ok(creds1.password.length >= 24);
});

test('hashRoomPassword produces salted 64-char SHA-256 hex and verifies accurately', async () => {
  const emptyHash = await hashRoomPassword('K7M9X', '   ');
  assert.equal(emptyHash, '');

  const hashA = await hashRoomPassword('K7M9X', 'MonSecret42');
  const hashB = await hashRoomPassword('OTHER', 'MonSecret42');
  assert.match(hashA, /^[a-f0-9]{64}$/);
  assert.notEqual(hashA, hashB, 'Same password in different rooms must produce distinct salted hashes');

  assert.equal(await verifyRoomPassword('K7M9X', 'MonSecret42', hashA), true);
  assert.equal(await verifyRoomPassword('k7m9x', 'MonSecret42', hashA), true);
  assert.equal(await verifyRoomPassword('K7M9X', 'MauvaisMdp', hashA), false);
  assert.equal(await verifyRoomPassword('K7M9X', '', hashA), false);
});

test('sanitizeLobbyInput enforces volumetric blueprint bounds and password invariants', async () => {
  const validHash = await hashRoomPassword('K7M9X', 'secret');
  const sanitized = sanitizeLobbyInput({
    roomId: ' k7m9x! ',
    name: 'A'.repeat(90),
    hostName: 'B'.repeat(40),
    mode: 'ctf',
    waveLimit: 5000,
    flagScoreLimit: 99,
    playerCount: 10,
    maxPlayers: 4,
    passwordHash: validHash,
  });

  assert.equal(sanitized.roomId, 'K7M9X');
  assert.equal(sanitized.name.length, 40);
  assert.equal(sanitized.hostName.length, 16);
  assert.equal(sanitized.waveLimit, 999);
  assert.equal(sanitized.flagScoreLimit, 20);
  assert.equal(sanitized.playerCount, 4);
  assert.equal(sanitized.hasPassword, true);
  assert.equal(sanitized.passwordHash, validHash);

  const rejectedBadHash = sanitizeLobbyInput({
    roomId: 'K7M9X',
    name: 'Test',
    hostName: 'Al',
    mode: 'waves',
    waveLimit: 10,
    flagScoreLimit: 3,
    passwordHash: 'not-a-sha256-hash',
  });
  assert.equal(rejectedBadHash.hasPassword, false);
  assert.equal(rejectedBadHash.passwordHash, '');
});

test('isLobbyFresh and formatPresenceDisplay detect stale heartbeats', () => {
  const now = 1_000_000;
  assert.equal(isLobbyFresh(now - 60_000, now), true);
  assert.equal(isLobbyFresh(now - 10 * 60_000, now), false);

  assert.equal(formatPresenceDisplay('in_lobby', now - 10_000, now).label, 'En salon');
  assert.equal(formatPresenceDisplay('online', now - 10 * 60_000, now).isOnline, false);
  assert.equal(formatPresenceDisplay('offline', now, now).label, 'Hors ligne');
});

test('deterministic IDs and auth error localization', () => {
  assert.equal(buildFriendRequestId('uidA', 'uidB'), 'uidA_uidB');
  assert.equal(buildRoomInviteId('k7m9x', 'uidB'), 'K7M9X_uidB');
  assert.match(mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }), /Email\/Password/);
  assert.match(mapFirebaseAuthError({ code: 'auth/user-not-found' }), /ID de compte introuvable/);
});
