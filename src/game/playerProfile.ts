/**
 * Ant Colony - Player Public Pseudo Persistence & Validation
 * Stores the player's chosen nickname from the Title Screen and reuses it
 * publicly across multiplayer rooms, lobby slots, and chat.
 */

export const PLAYER_PSEUDO_STORAGE_KEY = 'ant_colony_pseudo';
export const MIN_PSEUDO_LENGTH = 2;
export const MAX_PSEUDO_LENGTH = 16;

export interface PseudoValidationResult {
  valid: boolean;
  cleaned: string;
  error?: string;
}

/**
 * Strips disallowed control characters, collapses repeated spaces, and caps length.
 * Preserves a trailing space during typing only when trimEnds is false.
 */
export function sanitizePseudoInput(raw: string, trimEnds: boolean = false): string {
  const withoutControls = String(raw || '').replace(/[\u0000-\u001F\u007F]/g, '');
  const collapsed = withoutControls.replace(/\s{2,}/g, ' ');
  const normalized = trimEnds ? collapsed.trim() : collapsed.replace(/^\s+/, '');
  return normalized.slice(0, MAX_PSEUDO_LENGTH);
}

/**
 * Validates a pseudo before entering public Multiplayer.
 */
export function validatePseudo(raw: string): PseudoValidationResult {
  const cleaned = sanitizePseudoInput(raw, true);
  if (cleaned.length < MIN_PSEUDO_LENGTH) {
    return {
      valid: false,
      cleaned,
      error: `Choisissez un pseudo (${MIN_PSEUDO_LENGTH} caractères min.) pour le multijoueur.`,
    };
  }
  return { valid: true, cleaned };
}

export function loadSavedPseudo(): string {
  if (typeof window === 'undefined') return '';
  try {
    const stored = window.localStorage.getItem(PLAYER_PSEUDO_STORAGE_KEY);
    return stored ? sanitizePseudoInput(stored, true) : '';
  } catch {
    return '';
  }
}

export function savePseudo(raw: string): string {
  const cleaned = sanitizePseudoInput(raw, false);
  if (typeof window !== 'undefined') {
    try {
      const trimmed = cleaned.trim();
      if (trimmed) {
        window.localStorage.setItem(PLAYER_PSEUDO_STORAGE_KEY, trimmed);
      } else {
        window.localStorage.removeItem(PLAYER_PSEUDO_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota / privacy mode errors
    }
  }
  return cleaned;
}

export function getEffectiveSoloPseudo(raw: string): string {
  const cleaned = sanitizePseudoInput(raw, true);
  return cleaned.length >= MIN_PSEUDO_LENGTH ? cleaned : 'Commandant';
}
