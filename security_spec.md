# Ant Colony — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any path not explicitly matched is denied for all reads and writes.
2. **PII Isolation**: `email` exists ONLY inside `/users/{userId}` and is readable/writable ONLY by `request.auth.uid == userId`. No list access is permitted on `/users`, `/profiles`, or `/friendCodes`.
3. **Authenticated Account Identity on Writes**: All writes require an authenticated Firebase Auth account (`request.auth != null && request.auth.uid.size() >= 1`), backed by high-entropy generated Account IDs (`XXXX-XXXX-XXXX-XXXX`).
4. **Master Gate & Atomicity for Friendships**: A `/users/{userId}/friends/{friendUid}` document can only exist if `/users/{userId}` exists and MUST be created atomically in the same batch as `/friendRequests/{requestId}` transitioning to `status == 'accepted'` by `toUid == request.auth.uid`.
5. **Terminal State Locking**: Once a `/friendRequests/{requestId}` or `/roomInvites/{inviteId}` transitions away from `'pending'` (`'accepted'` or `'declined'`), or a `/lobbies/{roomId}` reaches `'ended'`, no further updates are permitted.
6. **Password Hash Integrity**: In `/lobbies/{roomId}` and `/roomInvites/{inviteId}`, `hasPassword == true` requires a 64-char lowercase hex SHA-256 `passwordHash`, and `hasPassword == false` requires `passwordHash == ""`. Plaintext passwords are never stored.
7. **Temporal Integrity**: All `createdAt` fields must equal `request.time` on create and remain immutable on update; all `updatedAt` fields must equal `request.time` on create and update.
8. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` or bound path ownership (`status == 'lobby'` for `/lobbies`, `fromUid == uid || toUid == uid` for `/friendRequests` and `/roomInvites`, `userId == uid` for `/users/{userId}/friends`).

## 2. The "Dirty Dozen" Adversarial Payloads (All MUST fail with PERMISSION_DENIED)
1. **PII Blanket Read**: Non-owner `GET /users/victimUid` -> DENIED.
2. **User Directory Scrape**: Authenticated `LIST /users` or `LIST /profiles` or `LIST /friendCodes` -> DENIED.
3. **Unauthenticated Write**: Write with `request.auth == null` -> DENIED.
4. **Identity Spoofing on Lobby Create**: `CREATE /lobbies/K7M9X` with `hostUid: "otherUid"` != `auth.uid` -> DENIED.
5. **Shadow / Ghost Field Injection**: `CREATE /lobbies/K7M9X` with extra `"isAdmin": true` or `"featured": true` -> DENIED by `keys().hasOnly(...)`.
6. **Value Poisoning on Update**: `UPDATE /lobbies/K7M9X` setting `playerCount: 999` or `name: "<1MB string>"` -> DENIED by `isValidLobbyRoom(incoming())`.
7. **Path ID Poisoning**: `CREATE /lobbies/<200-char junk with spaces>` -> DENIED by `isValidId(roomId)`.
8. **Non-Atomic Orphaned Friend Injection**: `CREATE /users/victimUid/friends/attackerUid` without an atomic accepted `/friendRequests/{reqId}` -> DENIED by `getAfter(...)`.
9. **Self-Friend Request**: `CREATE /friendRequests/uidA_uidA` with `fromUid == toUid` -> DENIED.
10. **Terminal State Mutation**: `UPDATE /friendRequests/uidA_uidB` when `existing().status == 'declined'` back to `'accepted'` -> DENIED.
11. **Backdated Timestamp Forge**: `CREATE /lobbies/K7M9X` with client-supplied `createdAt != request.time` -> DENIED.
12. **Password Hash Mismatch / Plaintext Leak**: `CREATE /lobbies/K7M9X` with `hasPassword: true` and `passwordHash: "secret123"` (non-64-hex) -> DENIED.
