/**
 * Pure domain helpers for Firebase Lobbies, Room Passwords, Friend Codes & Presence.
 * Validation limits and regex patterns mirror `firebase-blueprint.json` verbatim.
 */

import type { GameMode } from '../game/multiplayer';

export const FRIEND_CODE_REGEX = /^ANT-[A-Z0-9]{4,8}$/;
export const ACCOUNT_ID_REGEX = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
export const ACCOUNT_ID_STORAGE_KEY = 'ant_colony_account_id';
export const ROOM_CODE_REGEX = /^[A-Z0-9-]+$/;
export const DOC_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const PASSWORD_HASH_REGEX = /^([a-f0-9]{64})?$/;

export const MAX_ROOM_NAME_LENGTH = 40;
export const MAX_PSEUDO_LEN = 16;
export const MIN_PSEUDO_LEN = 2;
export const MAX_ROOM_PASSWORD_LENGTH = 32;
export const LOBBY_STALE_MS = 4 * 60 * 1000;
export const PRESENCE_STALE_MS = 5 * 60 * 1000;

const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export type PresenceStatus = 'online' | 'in_lobby' | 'in_game' | 'offline';

export interface SanitizedLobbyCreateInput {
  roomId: string;
  name: string;
  hostName: string;
  mode: GameMode;
  waveLimit: number;
  flagScoreLimit: number;
  playerCount: number;
  maxPlayers: number;
  hasPassword: boolean;
  passwordHash: string;
}

/**
 * Generates an unambiguous shareable friend code matching `^ANT-[A-Z0-9]{4,8}$`.
 */
export function generateFriendCode(randomFn: () => number = Math.random): string {
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor(randomFn() * FRIEND_CODE_ALPHABET.length);
    suffix += FRIEND_CODE_ALPHABET[Math.max(0, Math.min(FRIEND_CODE_ALPHABET.length - 1, idx))];
  }
  return `ANT-${suffix}`;
}

/**
 * Generates a high-entropy secret Account ID (`XXXX-XXXX-XXXX-XXXX`, 80 bits from unambiguous 32-char alphabet)
 * used for 1-click sign-in and cross-device restoration (Windows, Android, Web).
 */
export function generateAccountId(
  randomBytesFn?: (size: number) => Uint8Array
): string {
  const bytes = new Uint8Array(16);
  if (randomBytesFn) {
    bytes.set(randomBytesFn(16).slice(0, 16));
  } else if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

/**
 * Normalizes a pasted or typed Account ID (with or without dashes/spaces) into `XXXX-XXXX-XXXX-XXXX`.
 */
export function normalizeAccountId(raw: string): string {
  const compact = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  if (!compact) return '';
  const groups: string[] = [];
  for (let i = 0; i < compact.length; i += 4) {
    groups.push(compact.slice(i, i + 4));
  }
  return groups.join('-');
}

export function isValidAccountId(id: string): boolean {
  return ACCOUNT_ID_REGEX.test(id);
}

/**
 * Returns a fully masked representation of a secret Account ID for safe default display in Settings.
 */
export function maskAccountId(id: string | null | undefined): string {
  if (!id) return '••••-••••-••••-••••';
  return '••••-••••-••••-••••';
}

export function loadSavedAccountId(): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ACCOUNT_ID_STORAGE_KEY);
    if (!raw) return null;
    const normalized = normalizeAccountId(raw);
    return isValidAccountId(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function saveAccountId(accountId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const normalized = normalizeAccountId(accountId);
    if (isValidAccountId(normalized)) {
      window.localStorage.setItem(ACCOUNT_ID_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearSavedAccountId(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(ACCOUNT_ID_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Normalizes a pasted or typed friend code. Auto-prepends `ANT-` if only the suffix is entered.
 */
export function normalizeFriendCode(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('ANT-')) {
    return cleaned.slice(0, 12);
  }
  const stripped = cleaned.replace(/^ANT/, '').replace(/-/g, '');
  if (stripped.length >= 4 && stripped.length <= 8) {
    return `ANT-${stripped}`;
  }
  return cleaned.slice(0, 12);
}

export function isValidFriendCode(code: string): boolean {
  return FRIEND_CODE_REGEX.test(code);
}

export function buildFriendRequestId(fromUid: string, toUid: string): string {
  return `${fromUid}_${toUid}`;
}

export function buildRoomInviteId(roomId: string, toUid: string): string {
  return `${roomId.toUpperCase()}_${toUid}`;
}

async function sha256Hex(payload: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);

  const subtle =
    typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle
      ? globalThis.crypto.subtle
      : null;

  if (!subtle) {
    // Deterministic fallback only if WebCrypto is unavailable in an insecure HTTP test context
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < data.length; i++) {
      h1 ^= data[i];
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= data[i] + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    const base = `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
    return base.repeat(4).slice(0, 64);
  }

  const digestBuffer = await subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digestBuffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * Deterministically derives technical Firebase Auth credentials (synthetic email + strong password)
 * from a validated 16-char Account ID. Works identically on Web, Windows Electron, and Android Capacitor.
 */
export async function deriveAccountCredentials(
  rawAccountId: string
): Promise<{ accountId: string; email: string; password: string }> {
  const accountId = normalizeAccountId(rawAccountId);
  if (!isValidAccountId(accountId)) {
    throw new Error('Invalid Account ID format');
  }
  const [emailDigest, passDigest] = await Promise.all([
    sha256Hex(`ant-colony-id-email:v1:${accountId}`),
    sha256Hex(`ant-colony-id-secret:v1:${accountId}`),
  ]);
  return {
    accountId,
    email: `id-${emailDigest.slice(0, 24)}@antcolony.id`,
    password: `Ant#${passDigest.slice(0, 32)}`,
  };
}

/**
 * Computes a salted SHA-256 hex digest for a room password (never stores plaintext).
 * Returns empty string when password is empty.
 */
export async function hashRoomPassword(roomCode: string, password: string): Promise<string> {
  const trimmed = String(password || '').trim().slice(0, MAX_ROOM_PASSWORD_LENGTH);
  if (!trimmed) return '';
  const cleanCode = String(roomCode || '').trim().toUpperCase();
  return sha256Hex(`ant-colony-room:${cleanCode}:${trimmed}`);
}

export async function verifyRoomPassword(
  roomCode: string,
  candidatePassword: string,
  expectedHash: string
): Promise<boolean> {
  if (!expectedHash) return true;
  if (!PASSWORD_HASH_REGEX.test(expectedHash) || expectedHash.length !== 64) return false;
  const candidateHash = await hashRoomPassword(roomCode, candidatePassword);
  if (candidateHash.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHash.length; i++) {
    diff |= candidateHash.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function clampPseudoForFirestore(raw: string, fallback = 'Fourmi'): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, MAX_PSEUDO_LEN);
  if (cleaned.length < MIN_PSEUDO_LEN) {
    return fallback.slice(0, MAX_PSEUDO_LEN);
  }
  return cleaned;
}

export function sanitizeLobbyInput(input: {
  roomId: string;
  name: string;
  hostName: string;
  mode: GameMode;
  waveLimit: number;
  flagScoreLimit: number;
  playerCount?: number;
  maxPlayers?: number;
  passwordHash?: string;
}): SanitizedLobbyCreateInput {
  const roomId = String(input.roomId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  const hostName = clampPseudoForFirestore(input.hostName, 'Hôte Fourmi');
  const rawName = String(input.name || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, MAX_ROOM_NAME_LENGTH);
  const name = rawName || `Colonie de ${hostName}`;
  const mode: GameMode =
    input.mode === 'pvp' || input.mode === 'ctf' || input.mode === 'waves' ? input.mode : 'waves';
  const waveLimit = Math.max(1, Math.min(999, Math.round(Number(input.waveLimit) || 10)));
  const flagScoreLimit = Math.max(1, Math.min(20, Math.round(Number(input.flagScoreLimit) || 3)));
  const maxPlayers = Math.max(2, Math.min(4, Math.round(Number(input.maxPlayers) || 4)));
  const playerCount = Math.max(1, Math.min(maxPlayers, Math.round(Number(input.playerCount) || 1)));
  const cleanHash =
    typeof input.passwordHash === 'string' && /^[a-f0-9]{64}$/.test(input.passwordHash)
      ? input.passwordHash
      : '';
  const hasPassword = cleanHash.length === 64;

  return {
    roomId,
    name,
    hostName,
    mode,
    waveLimit,
    flagScoreLimit,
    playerCount,
    maxPlayers,
    hasPassword,
    passwordHash: cleanHash,
  };
}

export function isLobbyFresh(
  updatedAtMs: number | null | undefined,
  nowMs: number = Date.now(),
  maxAgeMs: number = LOBBY_STALE_MS
): boolean {
  if (!updatedAtMs || !Number.isFinite(updatedAtMs)) return true;
  return nowMs - updatedAtMs <= maxAgeMs;
}

export function formatPresenceDisplay(
  presence: PresenceStatus,
  updatedAtMs: number | null | undefined,
  nowMs: number = Date.now()
): { label: string; tone: 'emerald' | 'amber' | 'sky' | 'stone'; isOnline: boolean } {
  const isStale =
    typeof updatedAtMs === 'number' &&
    Number.isFinite(updatedAtMs) &&
    nowMs - updatedAtMs > PRESENCE_STALE_MS;

  if (presence === 'offline' || isStale) {
    return { label: 'Hors ligne', tone: 'stone', isOnline: false };
  }
  if (presence === 'in_lobby') {
    return { label: 'En salon', tone: 'amber', isOnline: true };
  }
  if (presence === 'in_game') {
    return { label: 'En partie', tone: 'sky', isOnline: true };
  }
  return { label: 'En ligne', tone: 'emerald', isOnline: true };
}

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Activez le fournisseur « Email/Password » dans Firebase Console (Authentication → Sign-in method) pour utiliser les ID de compte.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ID de compte introuvable. Vérifiez les 16 caractères saisis (ex. A7K9-M2P4-X8B3-N5Q6).';
    case 'auth/email-already-in-use':
      return 'Cet ID de compte existe déjà. Utilisez « Restaurer un ID » ou créez un nouvel ID.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessayez dans quelques instants.';
    case 'auth/network-request-failed':
      return 'Impossible de contacter Firebase. Vérifiez votre connexion Internet.';
    default:
      return 'Erreur d’authentification Firebase. Veuillez réessayer.';
  }
}
