import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import {
  buildFriendRequestId,
  buildRoomInviteId,
  isValidFriendCode,
  normalizeFriendCode,
  PresenceStatus,
} from './socialUtils';
import type { GameMode } from '../game/multiplayer';

export interface FriendCodeCard {
  uid: string;
  pseudo: string;
  friendCode: string;
}

export interface FriendEntry {
  friendUid: string;
  pseudo: string;
  friendCode: string;
  requestId: string;
  createdAtMs: number;
}

export interface FriendPresenceProfile {
  uid: string;
  pseudo: string;
  friendCode: string;
  presence: PresenceStatus;
  currentRoomId: string;
  currentRoomName: string;
  currentRoomHasPassword: boolean;
  updatedAtMs: number;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromPseudo: string;
  fromFriendCode: string;
  toUid: string;
  toPseudo: string;
  toFriendCode: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoomInviteRecord {
  id: string;
  fromUid: string;
  fromPseudo: string;
  toUid: string;
  roomId: string;
  roomName: string;
  mode: GameMode;
  hasPassword: boolean;
  passwordHash: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAtMs: number;
  updatedAtMs: number;
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function lookupFriendByCode(rawCode: string): Promise<FriendCodeCard | null> {
  const code = normalizeFriendCode(rawCode);
  if (!isValidFriendCode(code)) {
    return null;
  }
  const path = `friendCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'friendCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid: String(data.uid || ''),
      pseudo: String(data.pseudo || 'Fourmi'),
      friendCode: String(data.friendCode || code),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function sendFriendRequest(
  myProfile: { uid: string; pseudo: string; friendCode: string },
  target: FriendCodeCard
): Promise<{ ok: boolean; message: string }> {
  if (!target.uid || target.uid === myProfile.uid) {
    return { ok: false, message: 'Vous ne pouvez pas vous ajouter vous-même.' };
  }

  // Verify not already friends
  const existingFriendPath = `users/${myProfile.uid}/friends/${target.uid}`;
  try {
    const existingFriend = await getDoc(doc(db, 'users', myProfile.uid, 'friends', target.uid));
    if (existingFriend.exists()) {
      return { ok: false, message: `${target.pseudo} fait déjà partie de vos amis.` };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, existingFriendPath);
  }

  // Check if the other player already sent us a pending request
  const reverseId = buildFriendRequestId(target.uid, myProfile.uid);
  const reversePath = `friendRequests/${reverseId}`;
  try {
    const reverseSnap = await getDoc(doc(db, 'friendRequests', reverseId));
    if (reverseSnap.exists() && reverseSnap.data()?.status === 'pending') {
      return {
        ok: false,
        message: `${target.pseudo} vous a déjà envoyé une demande ! Acceptez-la dans vos demandes reçues.`,
      };
    }
  } catch {
    // Non-existent reverse doc or permission denial on absent doc is expected
  }

  const reqId = buildFriendRequestId(myProfile.uid, target.uid);
  const reqRef = doc(db, 'friendRequests', reqId);
  const reqPath = `friendRequests/${reqId}`;

  try {
    const existingReq = await getDoc(reqRef);
    if (existingReq.exists()) {
      const currentStatus = existingReq.data()?.status;
      if (currentStatus === 'pending') {
        return { ok: false, message: `Demande d’ami déjà envoyée à ${target.pseudo}.` };
      }
      // Clean up old accepted/declined record so a fresh pending request can be created
      await deleteDoc(reqRef);
    }
  } catch {
    // Document does not exist yet
  }

  try {
    await setDoc(reqRef, {
      fromUid: myProfile.uid,
      fromPseudo: myProfile.pseudo.slice(0, 16),
      fromFriendCode: myProfile.friendCode,
      toUid: target.uid,
      toPseudo: target.pseudo.slice(0, 16),
      toFriendCode: target.friendCode,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, message: `Demande d’ami envoyée à ${target.pseudo} !` };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reqPath);
  }
}

export async function acceptFriendRequest(
  request: FriendRequestRecord,
  myProfile: { uid: string; pseudo: string; friendCode: string }
): Promise<void> {
  const path = `friendRequests/${request.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friendRequests', request.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', myProfile.uid, 'friends', request.fromUid), {
      friendUid: request.fromUid,
      pseudo: request.fromPseudo.slice(0, 16),
      friendCode: request.fromFriendCode,
      requestId: request.id,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', request.fromUid, 'friends', myProfile.uid), {
      friendUid: myProfile.uid,
      pseudo: myProfile.pseudo.slice(0, 16),
      friendCode: myProfile.friendCode,
      requestId: request.id,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelOrDeleteFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  const path = `users/${myUid}/friends/${friendUid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', myUid, 'friends', friendUid));
    batch.delete(doc(db, 'users', friendUid, 'friends', myUid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function sendRoomInvite(
  myProfile: { uid: string; pseudo: string },
  friendUid: string,
  room: {
    roomId: string;
    roomName: string;
    mode: GameMode;
    hasPassword: boolean;
    passwordHash: string;
  }
): Promise<void> {
  const cleanRoomId = room.roomId.trim().toUpperCase();
  const inviteId = buildRoomInviteId(cleanRoomId, friendUid);
  const inviteRef = doc(db, 'roomInvites', inviteId);
  const path = `roomInvites/${inviteId}`;

  // Clear previous invite for the same room + friend if present
  try {
    const existing = await getDoc(inviteRef);
    if (existing.exists()) {
      await deleteDoc(inviteRef);
    }
  } catch {
    // Absent doc
  }

  const validHash = /^[a-f0-9]{64}$/.test(room.passwordHash) ? room.passwordHash : '';
  const hasPass = Boolean(room.hasPassword && validHash.length === 64);

  try {
    await setDoc(inviteRef, {
      fromUid: myProfile.uid,
      fromPseudo: myProfile.pseudo.slice(0, 16),
      toUid: friendUid,
      roomId: cleanRoomId,
      roomName: room.roomName.trim().slice(0, 40) || `Salon ${cleanRoomId}`,
      mode: room.mode,
      hasPassword: hasPass,
      passwordHash: hasPass ? validHash : '',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToRoomInvite(
  inviteId: string,
  status: 'accepted' | 'declined'
): Promise<void> {
  const path = `roomInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'roomInvites', inviteId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomInvite(inviteId: string): Promise<void> {
  const path = `roomInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'roomInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchFriendProfiles(
  friendUids: string[]
): Promise<Record<string, FriendPresenceProfile>> {
  const result: Record<string, FriendPresenceProfile> = {};
  const bounded = friendUids.slice(0, 50);
  await Promise.all(
    bounded.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'profiles', uid));
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const presence =
          data.presence === 'online' ||
          data.presence === 'in_lobby' ||
          data.presence === 'in_game' ||
          data.presence === 'offline'
            ? data.presence
            : 'offline';
        result[uid] = {
          uid,
          pseudo: String(data.pseudo || 'Fourmi'),
          friendCode: String(data.friendCode || ''),
          presence,
          currentRoomId: String(data.currentRoomId || ''),
          currentRoomName: String(data.currentRoomName || ''),
          currentRoomHasPassword: Boolean(data.currentRoomHasPassword),
          updatedAtMs: toMillis(data.updatedAt),
        };
      } catch {
        // Skip if friendship was concurrently revoked
      }
    })
  );
  return result;
}

export function subscribeFriends(
  myUid: string,
  onUpdate: (friends: FriendEntry[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${myUid}/friends`;
  const q = query(collection(db, 'users', myUid, 'friends'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: FriendEntry[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          friendUid: String(data.friendUid || d.id),
          pseudo: String(data.pseudo || 'Fourmi'),
          friendCode: String(data.friendCode || ''),
          requestId: String(data.requestId || ''),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => a.pseudo.localeCompare(b.pseudo));
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeIncomingFriendRequests(
  myUid: string,
  onUpdate: (requests: FriendRequestRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'friendRequests';
  const q = query(collection(db, path), where('toUid', '==', myUid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            fromUid: String(data.fromUid || ''),
            fromPseudo: String(data.fromPseudo || 'Fourmi'),
            fromFriendCode: String(data.fromFriendCode || ''),
            toUid: String(data.toUid || ''),
            toPseudo: String(data.toPseudo || 'Fourmi'),
            toFriendCode: String(data.toFriendCode || ''),
            status:
              data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending',
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          } as FriendRequestRecord;
        })
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeOutgoingFriendRequests(
  myUid: string,
  onUpdate: (requests: FriendRequestRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'friendRequests';
  const q = query(collection(db, path), where('fromUid', '==', myUid), limit(30));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            fromUid: String(data.fromUid || ''),
            fromPseudo: String(data.fromPseudo || 'Fourmi'),
            fromFriendCode: String(data.fromFriendCode || ''),
            toUid: String(data.toUid || ''),
            toPseudo: String(data.toPseudo || 'Fourmi'),
            toFriendCode: String(data.toFriendCode || ''),
            status:
              data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending',
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          } as FriendRequestRecord;
        })
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeIncomingRoomInvites(
  myUid: string,
  onUpdate: (invites: RoomInviteRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'roomInvites';
  const q = query(collection(db, path), where('toUid', '==', myUid), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const list = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const mode: GameMode =
            data.mode === 'pvp' || data.mode === 'ctf' || data.mode === 'waves'
              ? data.mode
              : 'waves';
          return {
            id: d.id,
            fromUid: String(data.fromUid || ''),
            fromPseudo: String(data.fromPseudo || 'Ami'),
            toUid: String(data.toUid || ''),
            roomId: String(data.roomId || ''),
            roomName: String(data.roomName || 'Salon'),
            mode,
            hasPassword: Boolean(data.hasPassword),
            passwordHash: String(data.passwordHash || ''),
            status:
              data.status === 'accepted' || data.status === 'declined' ? data.status : 'pending',
            createdAtMs: toMillis(data.createdAt),
            updatedAtMs: toMillis(data.updatedAt),
          } as RoomInviteRecord;
        })
        // Keep only pending invites from the last 15 minutes
        .filter((inv) => inv.status === 'pending' && now - inv.createdAtMs <= 15 * 60 * 1000)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
