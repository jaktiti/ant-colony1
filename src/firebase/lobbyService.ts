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
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';
import { isLobbyFresh, sanitizeLobbyInput } from './socialUtils';
import type { GameMode } from '../game/multiplayer';

export interface FirebaseLobbyRecord {
  roomId: string;
  name: string;
  hostUid: string;
  hostName: string;
  mode: GameMode;
  waveLimit: number;
  flagScoreLimit: number;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing' | 'ended';
  hasPassword: boolean;
  passwordHash: string;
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

function parseLobbyDoc(id: string, data: Record<string, unknown>): FirebaseLobbyRecord {
  const mode = data.mode === 'pvp' || data.mode === 'ctf' || data.mode === 'waves' ? data.mode : 'waves';
  const status =
    data.status === 'playing' || data.status === 'ended' || data.status === 'lobby'
      ? data.status
      : 'lobby';
  return {
    roomId: typeof data.roomId === 'string' ? data.roomId : id,
    name: typeof data.name === 'string' ? data.name : `Salon ${id}`,
    hostUid: typeof data.hostUid === 'string' ? data.hostUid : '',
    hostName: typeof data.hostName === 'string' ? data.hostName : 'Hôte',
    mode,
    waveLimit: typeof data.waveLimit === 'number' ? data.waveLimit : 10,
    flagScoreLimit: typeof data.flagScoreLimit === 'number' ? data.flagScoreLimit : 3,
    playerCount: typeof data.playerCount === 'number' ? data.playerCount : 1,
    maxPlayers: typeof data.maxPlayers === 'number' ? data.maxPlayers : 4,
    status,
    hasPassword: Boolean(data.hasPassword),
    passwordHash: typeof data.passwordHash === 'string' ? data.passwordHash : '',
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function publishLobbyRoom(params: {
  roomId: string;
  name: string;
  hostUid: string;
  hostName: string;
  mode: GameMode;
  waveLimit: number;
  flagScoreLimit: number;
  playerCount?: number;
  maxPlayers?: number;
  passwordHash?: string;
}): Promise<void> {
  const clean = sanitizeLobbyInput(params);
  if (!clean.roomId) return;
  const path = `lobbies/${clean.roomId}`;
  try {
    await setDoc(doc(db, 'lobbies', clean.roomId), {
      roomId: clean.roomId,
      name: clean.name,
      hostUid: params.hostUid,
      hostName: clean.hostName,
      mode: clean.mode,
      waveLimit: clean.waveLimit,
      flagScoreLimit: clean.flagScoreLimit,
      playerCount: clean.playerCount,
      maxPlayers: clean.maxPlayers,
      status: 'lobby',
      hasPassword: clean.hasPassword,
      passwordHash: clean.passwordHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLobbyConfigInFirestore(
  roomId: string,
  patch: {
    name?: string;
    hostName?: string;
    mode?: GameMode;
    waveLimit?: number;
    flagScoreLimit?: number;
    playerCount?: number;
    hasPassword?: boolean;
    passwordHash?: string;
  }
): Promise<void> {
  const cleanId = roomId.trim().toUpperCase();
  if (!cleanId) return;
  const path = `lobbies/${cleanId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) payload.name = patch.name.trim().slice(0, 40) || `Salon ${cleanId}`;
  if (patch.hostName !== undefined) payload.hostName = patch.hostName.trim().slice(0, 16) || 'Hôte';
  if (patch.mode !== undefined) payload.mode = patch.mode;
  if (patch.waveLimit !== undefined) payload.waveLimit = Math.max(1, Math.min(999, Math.round(patch.waveLimit)));
  if (patch.flagScoreLimit !== undefined) payload.flagScoreLimit = Math.max(1, Math.min(20, Math.round(patch.flagScoreLimit)));
  if (patch.playerCount !== undefined) payload.playerCount = Math.max(1, Math.min(4, Math.round(patch.playerCount)));
  if (patch.hasPassword !== undefined && patch.passwordHash !== undefined) {
    const validHash = /^[a-f0-9]{64}$/.test(patch.passwordHash) ? patch.passwordHash : '';
    payload.hasPassword = patch.hasPassword && validHash.length === 64;
    payload.passwordHash = payload.hasPassword ? validHash : '';
  }

  try {
    await updateDoc(doc(db, 'lobbies', cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLobbyStatusInFirestore(
  roomId: string,
  status: 'playing' | 'ended',
  playerCount: number
): Promise<void> {
  const cleanId = roomId.trim().toUpperCase();
  if (!cleanId) return;
  const path = `lobbies/${cleanId}`;
  try {
    await updateDoc(doc(db, 'lobbies', cleanId), {
      status,
      playerCount: Math.max(1, Math.min(4, Math.round(playerCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function heartbeatLobbyRoom(roomId: string): Promise<void> {
  const cleanId = roomId.trim().toUpperCase();
  if (!cleanId) return;
  const path = `lobbies/${cleanId}`;
  try {
    await updateDoc(doc(db, 'lobbies', cleanId), {
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Heartbeats can race with room deletion; avoid crashing the UI on missing doc
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('No document to update') || msg.includes('not-found')) return;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLobbyRoom(roomId: string): Promise<void> {
  const cleanId = roomId.trim().toUpperCase();
  if (!cleanId) return;
  const path = `lobbies/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'lobbies', cleanId));
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('not-found')) return;
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getLobbyRoom(roomId: string): Promise<FirebaseLobbyRecord | null> {
  const cleanId = roomId.trim().toUpperCase();
  if (!cleanId) return null;
  const path = `lobbies/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'lobbies', cleanId));
    if (!snap.exists()) return null;
    return parseLobbyDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeOpenLobbies(
  onUpdate: (rooms: FirebaseLobbyRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'lobbies';
  const q = query(collection(db, path), where('status', '==', 'lobby'), limit(30));

  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const rooms = snapshot.docs
        .map((d) => parseLobbyDoc(d.id, d.data() as Record<string, unknown>))
        .filter((room) => isLobbyFresh(room.updatedAtMs, now))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(rooms);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}
